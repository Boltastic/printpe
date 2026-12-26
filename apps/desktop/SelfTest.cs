using System;
using System.IO;
using System.Linq;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using QRCoder;
namespace PrintPe;

public static class SelfTest
{
    public static int Run(string[] args)
    {
        try
        {
            var plan = PrintEngine.Plan(new[] { 1, 2, 3 }, 1, 2, true, true);
            if (string.Join("|", plan.Select(a => string.Join(",", a))) != "1|2|3||1|2|3|") throw new Exception("Duplex boundary");
            var nup = PrintEngine.Plan(new[] { 1, 2, 3, 4, 5 }, 2, 2, false, false);
            if (string.Join("|", nup.Select(a => string.Join(",", a))) != "1,2|1,2|3,4|3,4|5|5") throw new Exception("Uncollated");
            using var qr = QRCodeGenerator.GenerateQrCode("https://example.test/shop/PP123", QRCodeGenerator.ECCLevel.Q);
            if (new PngByteQRCode(qr).GetGraphic(6).Length < 100) throw new Exception("QR");
            var devices = PrintEngine.Installed(); if (devices.Length > 0) PrintEngine.Papers(PrintEngine.Settings(devices[0]));
            Task.Run(async () => { using var doc = new PrintEngine.Source(); await doc.Load(File.ReadAllBytes(args[1]), JsonNode.Parse("{\"kind\":\"pdf\",\"count\":3}")!); using var bitmap = await doc.Render(2, 600); if (bitmap.Width < 100) throw new Exception("Page render"); }).GetAwaiter().GetResult();
            if (args.Contains("--virtual"))
            {
                var spec = JsonNode.Parse("""{"kind":"pdf","count":3,"pages":[1,3],"options":{"paper":"A4","sides":"single","copies":2,"collate":true,"orientation":"portrait","ink":"bw","fit":true,"nup":2}}""")!;
                var file = args[2] + ".pdf";
                Task.Run(() => PrintEngine.Send("Microsoft Print to PDF", "PrintPe generated layout test", File.ReadAllBytes(args[1]), spec, file)).GetAwaiter().GetResult();
                if (!File.Exists(file) || new FileInfo(file).Length < 500) throw new Exception("No PDF output");
            }
            if (args.Contains("--local-api"))
            {
                if (!new Uri(Api.Origin).IsLoopback || Environment.GetEnvironmentVariable("PRINTPE_DATA") == null) throw new Exception("Local isolated profile required.");
                Task.Run(async () =>
                {
                    var api = new Api();
                    await api.SignIn(Guid.NewGuid().ToString("N") + "@example.test", Guid.NewGuid().ToString(), true);
                    await api.Call("register", new { name = "Desktop test", owner = "Generated", address = "Local test" });
                    var restored = new Api();
                    if (!restored.Restore()) throw new Exception("Session missing");
                    var shop = await restored.Call("me"); if (shop["name"]!.ToString() != "Desktop test") throw new Exception("Wrong tenant");
                    await restored.Call("heartbeat", new { accepting = true, device = "Automated test" });
                    await restored.Call("queue"); await restored.Call("heartbeat", new { accepting = false, device = "Automated test" }); restored.Logout();
                }).GetAwaiter().GetResult();
            }
            File.WriteAllText(args[2], "PASS • duplex, copies, collation, QR, printer discovery (" + devices.Length + "), native PDF rendering" + (args.Contains("--local-api") ? ", registration, session restore and queue" : "")); return 0;
        }
        catch (Exception e) { File.WriteAllText(args[2], e.ToString()); return 1; }
    }
}
