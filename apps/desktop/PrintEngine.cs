using System;
using System.IO;
using System.Linq;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Printing;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using System.Collections.Generic;
using Windows.Data.Pdf;
using Windows.Storage.Streams;
using System.Printing;
using System.Runtime.InteropServices;
using System.Security.Cryptography;

namespace PrintPe;

public static class PrintEngine
{
    public static string[] Installed() => PrinterSettings.InstalledPrinters.Cast<string>().ToArray();
    public static PrinterSettings Settings(string printer) => new() { PrinterName = printer };
    public static string Paper(PaperSize p) => p.Kind.ToString();
    public static string[] Papers(PrinterSettings p) => p.PaperSizes.Cast<PaperSize>().Select(Paper).Intersect(new[] { "A4", "A3", "A5", "Letter", "Legal" }).ToArray();
    public static PrintQueue? Queue(string name) => new LocalPrintServer().GetPrintQueues(new[] { EnumeratedPrintQueueTypes.Local, EnumeratedPrintQueueTypes.Connections }).FirstOrDefault(q => q.FullName == name || q.Name == name);
    public static void Validate(string printer, JsonNode doc)
    {
        var p = Settings(printer); var s = doc["options"]!;
        if (!p.IsValid || !Papers(p).Contains(s["paper"]!.ToString()) || (!p.SupportsColor && s["ink"]!.ToString() == "colour") || (!p.CanDuplex && s["sides"]!.ToString() != "single")) throw new Exception("Select a printer supporting these paper, colour and duplex settings.");
        using var q = Queue(printer); q?.Refresh();
        if (q != null && (q.IsOffline || q.IsInError || q.IsOutOfPaper || q.IsPaperJammed || q.IsPaused)) throw new Exception("Printer needs attention: " + q.QueueStatus);
    }
    public sealed class Source : IDisposable
    {
        InMemoryRandomAccessStream? stream;
        PdfDocument? pdf;
        byte[]? image;
        public async Task Load(byte[] data, JsonNode doc)
        {
            if (doc["kind"]!.ToString() == "image") { image = data; return; }
            stream = new InMemoryRandomAccessStream();
            using (var writer = new DataWriter(stream)) { writer.WriteBytes(data); await writer.StoreAsync(); writer.DetachStream(); }
            stream.Seek(0); pdf = await PdfDocument.LoadFromStreamAsync(stream);
            if (pdf.PageCount != (uint)doc["count"]!) throw new Exception("PDF page count mismatch.");
        }
        public async Task<Bitmap> Render(int n, int max = 2400)
        {
            if (image != null) { using var m = new MemoryStream(image); using var b = new Bitmap(m); var result = new Bitmap(b); result.SetResolution(96, 96); return result; }
            using var page = pdf!.GetPage((uint)(n - 1)); using var mem = new InMemoryRandomAccessStream();
            var scale = Math.Min(3, max / Math.Max(page.Size.Width, page.Size.Height));
            var options = new PdfPageRenderOptions { DestinationWidth = (uint)Math.Max(1, page.Size.Width * scale), DestinationHeight = (uint)Math.Max(1, page.Size.Height * scale) };
            await page.RenderToStreamAsync(mem, options); mem.Seek(0); using var src = mem.AsStreamForRead(); using var bm = new Bitmap(src); var copy = new Bitmap(bm); copy.SetResolution((float)(96 * scale), (float)(96 * scale)); return copy;
        }
        public void Dispose() { stream?.Dispose(); image = null; }
    }
    public static int[][] Plan(int[] pages, int nup, int copies, bool duplex, bool collate)
    {
        var sides = pages.Chunk(nup).ToList();
        if (duplex && sides.Count % 2 != 0 && copies > 1) sides.Add(Array.Empty<int>());
        var sheets = sides.Chunk(duplex ? 2 : 1).ToArray();
        return (collate ? Enumerable.Range(0, copies).SelectMany(_ => sheets) : sheets.SelectMany(sheet => Enumerable.Repeat(sheet, copies))).SelectMany(x => x).ToArray();
    }
    public static async Task<string> Send(string printer, string title, byte[] bytes, JsonNode doc, string? testOutput = null)
    {
        Validate(printer, doc);
        using var source = new Source(); await source.Load(bytes, doc);
        using var job = new PrintDocument { DocumentName = title, PrintController = new StandardPrintController() };
        var s = doc["options"]!; var ps = job.PrinterSettings = Settings(printer);
        var mode = s["sides"]!.ToString(); ps.Copies = 1; ps.PrintToFile = false;
        if (testOutput != null)
        {
            if (printer != "Microsoft Print to PDF" || File.Exists(testOutput)) throw new Exception("Choose an unused virtual test path.");
            ps.PrintToFile = true; ps.PrintFileName = Path.GetFullPath(testOutput);
        }
        if (ps.CanDuplex) ps.Duplex = mode == "short" ? Duplex.Horizontal : mode == "long" ? Duplex.Vertical : Duplex.Simplex;
        job.DefaultPageSettings.PaperSize = ps.PaperSizes.Cast<PaperSize>().First(p => Paper(p) == s["paper"]!.ToString());
        job.DefaultPageSettings.Color = s["ink"]!.ToString() == "colour";
        var nup = (int)s["nup"]!;
        var plan = Plan(doc["pages"]!.AsArray().Select(n => (int)n!).ToArray(), nup, (int)s["copies"]!, mode != "single", (bool)s["collate"]!);
        var orientation = s["orientation"]!.ToString();
        using (var first = await source.Render(plan[0][0], 600)) job.DefaultPageSettings.Landscape = orientation == "landscape" || orientation == "auto" && first.Width > first.Height;
        int side = 0;
        job.PrintPage += (_, e) =>
        {
            var g = e.Graphics ?? throw new Exception("No print surface");
            var area = e.PageSettings.PrintableArea;
            g.TranslateTransform(-e.PageSettings.HardMarginX, -e.PageSettings.HardMarginY);
            var cols = nup == 4 || nup == 2 && area.Width > area.Height ? 2 : 1;
            var w = area.Width / cols; var h = area.Height / (nup / cols);
            for (int i = 0; i < plan[side].Length; i++)
            {
                using var b = source.Render(plan[side][i]).GetAwaiter().GetResult();
                float k = (bool)s["fit"]! ? Math.Min(w / b.Width, h / b.Height) : 100 / b.HorizontalResolution;
                var box = new RectangleF(area.X + i % cols * w, area.Y + i / cols * h, w, h);
                var state = g.Save(); g.SetClip(box); var rect = Rectangle.Round(new RectangleF(box.X + (w - b.Width * k) / 2, box.Y + (h - b.Height * k) / 2, b.Width * k, b.Height * k));
                using var attrs = new ImageAttributes();
                if (!e.PageSettings.Color) attrs.SetColorMatrix(new ColorMatrix(new[] { new[] { .299f, .299f, .299f, 0, 0 }, new[] { .587f, .587f, .587f, 0, 0 }, new[] { .114f, .114f, .114f, 0, 0 }, new[] { 0f, 0, 0, 1, 0 }, new[] { 0f, 0, 0, 0, 1 } }));
                g.DrawImage(b, rect, 0, 0, b.Width, b.Height, GraphicsUnit.Pixel, attrs); g.Restore(state);
            }
            e.HasMorePages = ++side < plan.Length;
        };
        job.Print();
        try { using var queue = Queue(printer); var found = queue?.GetPrintJobInfoCollection().FirstOrDefault(j => j.Name == title); if (found != null) return title + " #" + found.JobIdentifier; } catch (PrintSystemException) { }
        return title + " (ID unavailable)";
    }
}
