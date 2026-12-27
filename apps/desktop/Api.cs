using System;
using System.IO;
using System.Net.Http;
using System.Net.Http.Json;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using System.Security.Cryptography;
using System.Collections.Generic;

namespace PrintPe;

public sealed class Api
{
    readonly HttpClient client = new() { Timeout = TimeSpan.FromMinutes(2) };
    public static readonly string Home = Path.Combine(Environment.GetEnvironmentVariable("PRINTPE_DATA") ?? Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "PrintPe", "Data");
    public static string Origin = (Environment.GetEnvironmentVariable("PRINTPE_URL") ?? "https://printpe-seven.vercel.app").TrimEnd('/');
    static bool Local => new Uri(Origin).IsLoopback;
    static string Key=>(Local?"demo-key":Environment.GetEnvironmentVariable("PRINTPE_FIREBASE_KEY")??webKey);
    static string webKey="";
    async Task Configure(){
        if(Key!="")return;
        var config=await Read(await client.GetAsync(Origin+"/api/config"));
        webKey=config["apiKey"]!.ToString();
    }
    string AuthRoot => (Local ? "http://127.0.0.1:9099/" : "https://") + "identitytoolkit.googleapis.com/v1/accounts:";
    string Token = "", Refresh = "";
    DateTime expiry;
    string Vault => Path.Combine(Home, Local ? "demo.bin" : "account.bin");
    public Api() { Directory.CreateDirectory(Home); if (!Local && !Origin.StartsWith("https://")) throw new Exception("Set the HTTPS service URL and Firebase web key."); }
    static async Task<JsonNode> Read(HttpResponseMessage r)
    {
        var node = JsonNode.Parse(await r.Content.ReadAsStringAsync())!;
        if (!r.IsSuccessStatusCode) throw new Exception(node["error"] is JsonObject e ? e["message"]!.ToString() : node["error"]?.ToString() ?? "Connection failed");
        return node;
    }
    public async Task SignIn(string email, string password, bool create)
    {
        await Configure();
        var data = await Read(await client.PostAsJsonAsync(AuthRoot + (create ? "signUp" : "signInWithPassword") + "?key=" + Key, new { email, password, returnSecureToken = true }));
        Token = data["idToken"]!.ToString(); Refresh = data["refreshToken"]!.ToString(); expiry = DateTime.UtcNow.AddMinutes(50);
        if (create && !Local) { await Read(await client.PostAsJsonAsync(AuthRoot + "sendOobCode?key=" + Key, new { requestType = "VERIFY_EMAIL", idToken = Token })); throw new Exception("Open your verification email, then sign in."); }
        if (Local && create)
        {
            var r = await client.PostAsJsonAsync(AuthRoot + "sendOobCode?key=" + Key, new { requestType = "VERIFY_EMAIL", idToken = Token });
            await Read(r);
            var codes = JsonNode.Parse(await client.GetStringAsync("http://127.0.0.1:9099/emulator/v1/projects/demo-printpe/oobCodes"))!["oobCodes"]!.AsArray();
            foreach (var c in codes) if (c!["email"]!.ToString() == email && c["requestType"]!.ToString() == "VERIFY_EMAIL")
            {
                await Read(await client.PostAsJsonAsync(AuthRoot + "update?key=" + Key, new { oobCode = c["oobCode"]!.ToString() })); break;
            }
            await SignIn(email, password, false); return;
        }
        Save();
    }
    public async Task Reset(string email) {await Configure();await Read(await client.PostAsJsonAsync(AuthRoot + "sendOobCode?key=" + Key, new { requestType = "PASSWORD_RESET", email }));}
    readonly object sessionLock = new();
    void Save()
    {
        var tmp=Vault+".tmp";
        try {
            File.WriteAllBytes(tmp, ProtectedData.Protect(Encoding.UTF8.GetBytes(Refresh), Encoding.UTF8.GetBytes(Origin), DataProtectionScope.CurrentUser));
            File.Move(tmp,Vault,true);
        } finally { File.Delete(tmp); }
    }
    public void Logout() { lock(sessionLock) { Token = Refresh = ""; expiry=default; File.Delete(Vault); } }
    public bool Restore() { if (!File.Exists(Vault)) return false; Refresh = Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(Vault), Encoding.UTF8.GetBytes(Origin), DataProtectionScope.CurrentUser)); return true; }
    public async Task<JsonNode> Call(string op, object? payload = null)
    {
        await Configure();
        if (expiry < DateTime.UtcNow && Refresh != "")
        {
            var endpoint = (Local ? "http://127.0.0.1:9099/" : "https://") + "securetoken.googleapis.com/v1/token?key=" + Key;
            var original=Refresh;
            var data = await Read(await client.PostAsync(endpoint, new FormUrlEncodedContent(new Dictionary<string, string> { { "grant_type", "refresh_token" }, { "refresh_token", original } })));
            lock(sessionLock) {
                if(Refresh!=original)throw new OperationCanceledException("The active session changed.");
                Token = data["id_token"]!.ToString(); Refresh = data["refresh_token"]!.ToString(); expiry = DateTime.UtcNow.AddMinutes(50); Save();
            }
        }
        var body = payload == null ? new JsonObject() : JsonSerializer.SerializeToNode(payload)!.AsObject(); body["op"] = op;
        using var req = new HttpRequestMessage(HttpMethod.Post, Origin + "/api") { Content = JsonContent.Create(body) };
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Token);
        using var response = await client.SendAsync(req);
        return await Read(response);
    }
    public async Task<byte[]> Fetch(string id, int index, JsonNode doc)
    {
        using var buf = new MemoryStream(); long size = (long)doc["size"]!;
        if (size > 150 * 1024 * 1024) throw new Exception("Document too large.");
        if(doc["localKey"] is JsonNode key){
            var state=await Call("localAccess",new {id,index});
            if(state["key"]?.ToString()!=key.ToString())throw new IOException("Document no longer available.");
            buf.Write(await Task.Run(()=>DirectReceiver.Read(key.ToString())));
        }
        else while (buf.Length < size) { var r = await Call("download", new { id, index, offset = buf.Length }); var data = Convert.FromBase64String(r["data"]!.ToString()); if (data.Length == 0) throw new IOException(); buf.Write(data); }
        var bytes = buf.ToArray();
        if (!Convert.ToHexString(SHA256.HashData(bytes)).Equals(doc["hash"]!.ToString(), StringComparison.OrdinalIgnoreCase)) throw new IOException("Document integrity check failed.");
        return bytes;
    }
}
