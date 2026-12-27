using Microsoft.Web.WebView2.Core;
using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Collections.Generic;
using System.Threading.Tasks;
using System.Security.Cryptography;
using System.Windows.Interop;
using Windows.Graphics.Imaging;
using Windows.Storage.Streams;

namespace PrintPe;

public sealed class DirectReceiver(Api api) : IDisposable
{
    sealed class Transfer(JsonArray files)
    {
        public readonly JsonArray Files = files;
        public readonly List<MemoryStream> Buffers = files.Select(_ => new MemoryStream()).ToList();
        public readonly List<string> Digests = new();
        public bool Processing;
    }
    public readonly string Id = CounterId();
    static string CounterId()
    {
        var path=Path.Combine(Api.Home,"counter-"+Hash(Encoding.UTF8.GetBytes(Api.Origin))+".id");
        if(File.Exists(path) && Guid.TryParse(File.ReadAllText(path),out var saved))return saved.ToString();
        var id=Guid.NewGuid().ToString();
        File.WriteAllText(path,id);
        return id;
    }
    readonly Dictionary<string, Transfer> active = new();
    CoreWebView2Controller? controller;
    readonly TaskCompletionSource ready = new(TaskCreationOptions.RunContinuationsAsynchronously);
    static readonly string Root = Path.Combine(Api.Home, "Inbox", Hash(Encoding.UTF8.GetBytes(Api.Origin)));
    static string Hash(byte[] bytes) => Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
    static string Location(string key)
    {
        if (key.Length != 20 || !key.All(char.IsAsciiLetterOrDigit)) throw new InvalidDataException();
        return Path.Combine(Root, key+".ppe");
    }
    public static byte[] Read(string key)
    {
        var path=Location(key);
        if (!File.Exists(path) || File.GetLastWriteTimeUtc(path)<DateTime.UtcNow.AddHours(-24))
            throw new IOException("Document unavailable. Open this order on the receiving PC or request a new transfer.");
        return ProtectedData.Unprotect(File.ReadAllBytes(path), Encoding.UTF8.GetBytes(key), DataProtectionScope.CurrentUser);
    }
    public static void Sweep(JsonArray orders)
    {
        if (!Directory.Exists(Root)) return;
        foreach(var order in orders.OfType<JsonNode>())
        {
            if(order["status"]?.ToString() is not ("Completed" or "Cancelled" or "Rejected" or "Expired")) continue;
            foreach(var d in order["docs"]!.AsArray())
                if(d?["localKey"] is JsonNode k) File.Delete(Location(k.ToString()));
        }
        foreach(var file in Directory.EnumerateFiles(Root,"*.ppe"))
            if(File.GetLastWriteTimeUtc(file)<DateTime.UtcNow.AddHours(-24))File.Delete(file);
    }
    public async Task Start(System.Windows.Window window)
    {
        Directory.CreateDirectory(Root);
        Sweep(new());
        var environment=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Api.Home,"WebRTC"));
        controller=await environment.CreateCoreWebView2ControllerAsync(new WindowInteropHelper(window).EnsureHandle());
        controller.IsVisible=false;
        var web=controller.CoreWebView2;
        web.Settings.AreDevToolsEnabled=false;
        web.Settings.AreHostObjectsAllowed=false;
        web.NavigationStarting+=(_,e)=>{ if(e.Uri!="about:blank" && !e.Uri.StartsWith("data:text/html")) e.Cancel=true; };
        web.WebMessageReceived+=(_,e)=>Message(JsonNode.Parse(e.WebMessageAsJson)!);
        using var reader=new StreamReader(typeof(DirectReceiver).Assembly.GetManifestResourceStream("PrintPe.Receiver.html")!);
        web.NavigateToString(reader.ReadToEnd());
        await ready.Task.WaitAsync(TimeSpan.FromSeconds(15));
    }
    void Send(object data)=>controller?.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(data));
    public async Task Poll()
    {
        if (active.Count >= 3) return;
        var list=await api.Call("inbox",new {receiver=Id});
        foreach(var row in list.AsArray().OfType<JsonNode>())
        {
            if(active.Count>=3)break;
            string key=row["key"]!.ToString();
            if(!active.TryAdd(key,new Transfer(row["files"]!.AsArray())))continue;
            Send(new {key,offer=row["offer"]!.ToString(),files=row["files"],local=new Uri(Api.Origin).IsLoopback});
        }
    }
    static async Task<(byte[] Bytes,int Pages)> Validate(byte[] data,string mime)
    {
        using var stream=new InMemoryRandomAccessStream();
        using(var writer=new DataWriter(stream)){writer.WriteBytes(data);await writer.StoreAsync();writer.DetachStream();}
        stream.Seek(0);
        if(mime=="application/pdf")
        {
            if(!data.AsSpan().StartsWith("%PDF-"u8))throw new InvalidDataException();
            var pdf=await Windows.Data.Pdf.PdfDocument.LoadFromStreamAsync(stream);
            if(pdf.IsPasswordProtected || pdf.PageCount is <1 or >500)throw new InvalidDataException();
            return (data,(int)pdf.PageCount);
        }
        var decoder=await BitmapDecoder.CreateAsync(stream);
        if(!decoder.DecoderInformation.MimeTypes.Contains(mime) || decoder.FrameCount!=1 ||
            (long)decoder.PixelWidth*decoder.PixelHeight>36000000)throw new InvalidDataException();
        using var output=new InMemoryRandomAccessStream();
        var encoder=await BitmapEncoder.CreateAsync(BitmapEncoder.JpegEncoderId,output);
        var pixels=await decoder.GetPixelDataAsync(BitmapPixelFormat.Bgra8,BitmapAlphaMode.Straight,
            new BitmapTransform(),ExifOrientationMode.RespectExifOrientation,ColorManagementMode.ColorManageToSRgb);
        var raw=pixels.DetachPixelData();
        for(int i=0;i<raw.Length;i+=4){
            int alpha=raw[i+3];
            for(int c=0;c<3;c++)raw[i+c]=(byte)(255-(255-raw[i+c])*alpha/255);
            raw[i+3]=255;
        }
        encoder.SetPixelData(BitmapPixelFormat.Bgra8,BitmapAlphaMode.Ignore,decoder.OrientedPixelWidth,
            decoder.OrientedPixelHeight,96,96,raw);
        await encoder.FlushAsync();
        output.Seek(0);
        using var reader=new DataReader(output);
        var result=new byte[checked((int)output.Size)];
        await reader.LoadAsync((uint)result.Length);reader.ReadBytes(result);
        return (result,1);
    }
    async void Message(JsonNode msg)
    {
        string type=msg["type"]!.ToString();
        if(type=="ready"){ready.TrySetResult();return;}
        string key=msg["key"]!.ToString();
        if(!active.TryGetValue(key,out var session))return;
        if(type=="closed"){active.Remove(key);return;}
        try
        {
            if(type=="answer"){
                await api.Call("answer",new {key,receiver=Id,answer=msg["answer"]!.ToString()});
                return;
            }
            if(type!="block" || session.Processing)return;
            int n=(int)msg["n"]!;
            var buffer=session.Buffers[n];
            var part=Convert.FromBase64String(msg["data"]!.ToString());
            var size=(long)session.Files[n]!["size"]!;
            if(buffer.Length+part.Length>size)throw new InvalidDataException();
            buffer.Write(part);
            if(buffer.Length!=size)return;
            session.Digests.Add(msg["digest"]!.ToString());
            if(session.Digests.Count!=session.Files.Count)return;
            session.Processing=true;
            var docs=new List<object>();
            for(int i=0;i<session.Files.Count;i++){
                var f=session.Files[i]!;
                var k=f["key"]!.ToString();
                var bytes=session.Buffers[i].ToArray();
                if(Hash(bytes)!=session.Digests[i])throw new InvalidDataException();
                var (validated,count)=await Task.Run(()=>Validate(bytes,f["mime"]!.ToString()));
                if(!active.ContainsKey(key))return;
                await Task.Run(()=>File.WriteAllBytes(Location(k),ProtectedData.Protect(validated,
                    Encoding.UTF8.GetBytes(k),DataProtectionScope.CurrentUser)));
                docs.Add(new {key=k,count,size=validated.Length,hash=Hash(validated)});
            }
            await api.Call("received",new {key,receiver=Id,docs});
            Send(new {key,ok=true});
        }
        catch(Exception ex){
            System.Diagnostics.Trace.WriteLine("Direct transfer: "+ex.GetType().Name);
            if(controller!=null)Send(new {key,ok=false});
        }
    }
    public void Dispose(){active.Clear();controller?.Close();controller=null;}
}
