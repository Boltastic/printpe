using System;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Controls;
using System.Windows.Threading;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using System.Diagnostics;
using System.Globalization;
using QRCoder;

namespace PrintPe;

public class Program
{
    [STAThread]
    public static int Main(string[] args)
    {
        if (args.Contains("--test")) return SelfTest.Run(args);
        if (args.Length == 2 && args[0] == "--capture-login")
        {
            var appTest = new Application();
            var window = new Shell();
            window.CaptureLogin(args[1]);
            window.Close();
            return 0;
        }
        var app = new Application(); app.Run(new Shell()); return 0;
    }
}
public sealed class ShopModel
{
    public JsonNode Shop = new JsonObject(); public JsonArray Orders = new();
    public string Code => Shop["code"]!.ToString();
    public bool Online => (bool)Shop["accepting"]!;
    public string Link => Api.Origin + "/shop/" + Code;
    public IEnumerable<JsonNode> Live => Orders.OfType<JsonNode>().Where(x => !new[] { "Completed", "Cancelled", "Rejected", "Expired" }.Contains(x["status"]!.ToString()));
    public static DateTime Date(JsonNode o) => DateTimeOffset.FromUnixTimeMilliseconds((long)o["created"]!).ToOffset(TimeSpan.FromHours(5.5)).DateTime;
    public static string Money(long p) => "₹" + (p / 100m).ToString("N2", CultureInfo.GetCultureInfo("en-IN"));
}
public partial class Shell : Window
{
    readonly Api api = new(); readonly ShopModel model = new();
    readonly StackPanel main = new(), nav = new() { Background = Brush("#10214A") };
    readonly TextBlock info = Text("", 13), connection = Text("", 13);
    readonly DispatcherTimer timer = new() { Interval = TimeSpan.FromSeconds(6) };
    bool busy, polling; string tab = "Dashboard", printer = "", query = "";
    DateTime heartbeat; int failures;
    readonly System.Windows.Forms.NotifyIcon tray = new() { Icon = System.Drawing.Icon.ExtractAssociatedIcon(Environment.ProcessPath!), Text = "PrintPe", Visible = true };
    static SolidColorBrush Brush(string c) => new((Color)ColorConverter.ConvertFromString(c));
    static TextBlock Text(string s, double size = 15, string colour = "#172442", bool bold = false) => new() { Text = s, FontSize = size, Foreground = Brush(colour), TextWrapping = TextWrapping.Wrap, FontWeight = bold ? FontWeights.SemiBold : FontWeights.Normal, Margin = new Thickness(0, 5, 0, 6) };
    static TextBox Field(Panel p, string label, string value = "", double width = 400)
    {
        p.Children.Add(Text(label, 13, "#465676", true)); var input = new TextBox { Text = value, Padding = new Thickness(10, 8, 10, 8), Width = width, FontSize = 15, HorizontalAlignment = HorizontalAlignment.Left, BorderBrush = Brush("#BCC8DC"), Margin = new Thickness(0, 0, 12, 6) };
        p.Children.Add(input); return input;
    }
    Button Btn(Panel p, string label, Func<Task> click, bool primary = false, bool menu = false)
    {
        var b = new Button { Content = label, FontSize = 14, FontWeight = FontWeights.SemiBold, HorizontalAlignment = menu ? HorizontalAlignment.Stretch : HorizontalAlignment.Left, HorizontalContentAlignment = HorizontalAlignment.Left, Padding = new Thickness(15, 11, 15, 11), BorderThickness = new Thickness(0), Cursor = System.Windows.Input.Cursors.Hand, Background = Brush(primary ? "#164DED" : menu ? "#10214A" : "#E9EFFE"), Foreground = menu || primary ? Brushes.White : Brush("#173B94"), Margin = new Thickness(0, 4, 8, 4) };
        b.Click += async (_, _) => await Guard(click); p.Children.Add(b); return b;
    }
    static WrapPanel Row(Panel p) { var row = new WrapPanel(); p.Children.Add(row); return row; }
    static StackPanel Card(Panel p, double width = double.NaN)
    {
        var col = new StackPanel(); p.Children.Add(new Border { Background = Brushes.White, CornerRadius = new CornerRadius(10), BorderBrush = Brush("#DEE5F0"), BorderThickness = new Thickness(1), Margin = new Thickness(0, 6, 10, 6), Padding = new Thickness(18), Width = width, Child = col }); return col;
    }
    async Task Guard(Func<Task> action)
    {
        if (busy) return; busy = true; info.Text = "";
        try { await action(); } catch (Exception ex) { info.Text = ex.Message; } finally { busy = false; }
    }
    public Shell()
    {
        Title = "PrintPe   •   Print shop"; Width = 1140; Height = 790; MinWidth = 850; MinHeight = 620; WindowStartupLocation = WindowStartupLocation.CenterScreen; Background = Brush("#F5F7FC"); FontFamily = new FontFamily("Segoe UI");
        var grid = new DockPanel(); Content = grid; nav.Width = 216; DockPanel.SetDock(nav, Dock.Left); grid.Children.Add(nav);
        var bar = new StackPanel { Margin = new Thickness(30, 12, 30, 8) }; bar.Children.Add(connection); info.Foreground = Brush("#BF3127"); bar.Children.Add(info);
        DockPanel.SetDock(bar, Dock.Top); grid.Children.Add(bar);
        main.Margin = new Thickness(30, 0, 26, 30);
        grid.Children.Add(new ScrollViewer { Content = main, VerticalScrollBarVisibility = ScrollBarVisibility.Auto });
        Loaded += async (_, _) => { Login(); await Guard(async () => { if (api.Restore()) await Enter(); }); };
        timer.Tick += async (_, _) => await Poll();
        tray.DoubleClick += (_, _) => { Show(); WindowState = WindowState.Normal; Activate(); };
        StateChanged += (_, _) => { if (WindowState == WindowState.Minimized) Hide(); };
        Closed += (_, _) => { timer.Stop(); tray.Dispose(); };
    }
    void Sidebar(bool signed)
    {
        nav.Children.Clear(); var logo = Text("PrintPe", 31, "#FFFFFF", true); logo.Margin = new Thickness(22, 24, 0, 30); nav.Children.Add(logo);
        if (!signed) { nav.Children.Add(new TextBlock { Text = "Scan. Upload. Print.", Foreground = Brush("#BDD1FF"), Margin = new Thickness(22, 0, 0, 0) }); return; }
        foreach (var t in new[] { "Dashboard", "Live orders", "Order history", "Printers", "Pricing", "Shop QR", "Reports", "Settings", "Help & support" }) Btn(nav, "   " + t, () => { ShowTab(t); return Task.CompletedTask; }, tab == t, true);
        Btn(nav, "   Sign out", async () => { timer.Stop(); try { await Heart(false); } finally { api.Logout(); model.Orders = new(); Login(); } }, false, true);
    }
    void Login()
    {
        Sidebar(false); timer.Stop(); main.Children.Clear();
        connection.Text = Api.Origin + "   •   " + (new Uri(Api.Origin).IsLoopback ? "Local pilot · generated files only" : "PrintPe Desktop 0.1.0");
        main.Children.Add(Text("Welcome to PrintPe", 34, "#10214A", true)); main.Children.Add(Text("Sign in or register with your shop email."));
        var form = Card(main); var email = Field(form, "Business email");
        form.Children.Add(Text("Password", 13)); var pass = new PasswordBox { Width = 400, HorizontalAlignment = HorizontalAlignment.Left, Padding = new Thickness(10), Margin = new Thickness(0, 0, 0, 12) }; form.Children.Add(pass);
        var actions = Row(form);
        foreach (bool create in new[] { false, true }) Btn(actions, create ? "Register shop" : "Sign in", async () => { await api.SignIn(email.Text.Trim(), pass.Password, create); await Enter(); }, !create);
        Btn(form, "Reset password", async () => { await api.Reset(email.Text.Trim()); info.Text = "Check your email for a password reset link."; });
    }
    public void CaptureLogin(string output)
    {
        Login();
        var body = (DockPanel)Content;
        body.Background = Background;
        body.Measure(new Size(1100, 680)); body.Arrange(new Rect(0, 0, 1100, 680)); body.UpdateLayout();
        var bmp = new RenderTargetBitmap(1100, 680, 96, 96, PixelFormats.Pbgra32);
        bmp.Render(body);
        var encoder = new PngBitmapEncoder(); encoder.Frames.Add(BitmapFrame.Create(bmp));
        using var fs = new FileStream(output, FileMode.CreateNew); encoder.Save(fs);
    }
    async Task Enter()
    {
        model.Shop = await api.Call("me");
        if (!(bool)model.Shop["registered"]!) { Profile(true); return; }
        var list = PrintEngine.Installed();
        var pref = Path.Combine(Api.Home, "printer.txt");
        printer = File.Exists(pref) ? File.ReadAllText(pref) : "";
        if (!list.Contains(printer)) printer = new System.Drawing.Printing.PrinterSettings().PrinterName;
        await Heart(null); model.Orders = (await api.Call("queue")).AsArray(); ShowTab("Dashboard"); timer.Start();
    }
    async Task Heart(bool? accepting)
    {
        var answer = await api.Call("heartbeat", new { device = Environment.MachineName, accepting }); model.Shop["accepting"] = (bool)answer["accepting"]!; heartbeat = DateTime.UtcNow;
        connection.Text = model.Shop["name"] + "    /    Connected    •    " + (model.Online ? "Accepting orders" : "Paused") + "    /    " + Api.Origin;
    }
    async Task Poll()
    {
        if (busy || polling) return; polling = true;
        try
        {
            if ((DateTime.UtcNow - heartbeat).TotalSeconds > 35) await Heart(null);
            var orders = (await api.Call("queue")).AsArray();
            if (!timer.IsEnabled) return;
            var newest = orders.FirstOrDefault(); if (newest != null && !model.Orders.Any(o => o!["id"]!.ToString() == newest["id"]!.ToString()))
            {
                System.Media.SystemSounds.Asterisk.Play(); tray.ShowBalloonTip(4500, "New print order", newest["pickup"]!.ToString(), System.Windows.Forms.ToolTipIcon.Info);
            }
            var changed = orders.ToJsonString() != model.Orders.ToJsonString();
            model.Orders = orders;
            if (changed && !busy && tab is "Dashboard" or "Live orders" or "Reports") ShowTab(tab);
            failures = 0; timer.Interval = TimeSpan.FromSeconds(6);
        }
        catch (Exception e) { connection.Text = "Disconnected · retrying   /   " + e.Message; heartbeat = DateTime.MinValue; timer.Interval = TimeSpan.FromSeconds(Math.Min(45, 6 * ++failures)); }
        finally { polling = false; }
    }
    void ShowTab(string name)
    {
        tab = name; Sidebar(true); main.Children.Clear(); main.Children.Add(Text(name, 30, "#10214A", true));
        switch (name)
        {
            case "Settings": Profile(false); break;
            case "Pricing": Pricing(); break;
            case "Shop QR": Qr(); break;
            case "Printers": Printers(); break;
            case "Reports": Reports(); break;
            case "Help & support":
                main.Children.Add(Text("1   Choose a printer and check its capabilities.\n2   Set your rates and supported options in Pricing.\n3   Display your Shop QR, then start accepting orders.\n4   Collect payment, approve the print and check the output before marking it ready.\n\nIf printing was interrupted, inspect the printer and Windows queue before reconciling. Never retry an uncertain job automatically.\n\nPrintPe 0.1.0"));
                Btn(main, "Check for updates", async () => { var r = await api.Call("release"); MessageBox.Show("Installed 0.1.0   •   Available " + r["version"] + "\nUse the download page for manual updates."); });
                Btn(main, "Open support", () => Open(Api.Origin + "/support")); break;
            case "Dashboard":
                var actions = Row(main);
                Btn(actions, model.Online ? "Pause orders" : "Start accepting orders", async () => { if (!model.Online && !PrintEngine.Settings(printer).IsValid) throw new Exception("Choose a valid printer first."); await Heart(!model.Online); ShowTab(tab); }, true);
                Btn(actions, "Open shop link", () => Open(model.Link));
                Metrics(Today()); main.Children.Add(Text("Live queue", 20, "#10214A", true)); Orders(model.Live); break;
            case "Live orders": Orders(model.Live); break;
            default:
                var filter = Field(main, "Search by pickup code, status, date, printer, payment or ID", query);
                var row = Row(main); Btn(row, "Search", () => { query = filter.Text.Trim(); ShowTab(tab); return Task.CompletedTask; }, true);
                var results = model.Orders.OfType<JsonNode>().Where(o => (o.ToJsonString() + " " + ShopModel.Date(o).ToString("yyyy-MM-dd")).Contains(query, StringComparison.OrdinalIgnoreCase)).ToList();
                Btn(row, "Export CSV", () => Export(results)); Orders(results); break;
        }
    }
    static Task Open(string link) { Process.Start(new ProcessStartInfo(link) { UseShellExecute = true }); return Task.CompletedTask; }
    void Profile(bool create)
    {
        main.Children.Clear(); main.Children.Add(Text(create ? "Set up your shop" : "Shop details", 28, "#10214A", true));
        var c = Card(main); var s = model.Shop; var name = Field(c, "Shop name", s["name"]?.ToString() ?? ""); var owner = Field(c, "Owner", s["owner"]?.ToString() ?? "");
        var address = Field(c, "Address, city, state and PIN code", s["address"]?.ToString() ?? ""); var phone = Field(c, "Business phone (optional)", s["phone"]?.ToString() ?? "");
        Btn(c, create ? "Register and choose printer" : "Save changes", async () =>
        {
            await api.Call(create ? "register" : "settings", new { name = name.Text, owner = owner.Text, address = address.Text, phone = phone.Text, rates = s["rates"] });
            if (create) { await Enter(); ShowTab("Printers"); } else { model.Shop = await api.Call("me"); await Heart(null); ShowTab("Settings"); }
        }, true);
    }
    void Pricing()
    {
        var r = model.Shop["rates"]!; var c = Card(main); var row = Row(c); var inputs = new Dictionary<string, TextBox>();
        foreach (var (key, label) in new[] { ("bw", "B&W / side"), ("colour", "Colour / side"), ("bwDuplex", "B&W duplex / sheet"), ("colourDuplex", "Colour duplex / sheet"), ("minimum", "Minimum order"), ("maxCopies", "Maximum copies"), ("maxMB", "File limit (MB)") }) { var col = new StackPanel(); row.Children.Add(col); bool cash = !key.StartsWith("max"); inputs[key] = Field(col, label + (cash ? " (₹)" : ""), ((int)r[key]! / (cash ? 100m : 1m)).ToString(), 180); }
        var caps = PrintEngine.Settings(printer);
        var papers = PrintEngine.Papers(caps);
        var checks = new Dictionary<string, CheckBox>();
        foreach (var k in papers.Concat(new[] { "allowColour", "duplex" }))
        {
            var check = new CheckBox { Content = k == "allowColour" ? "Colour printing" : k == "duplex" ? "Duplex printing" : k, Margin = new Thickness(0, 8, 0, 4), IsChecked = k == "allowColour" ? caps.SupportsColor && (bool)r[k]! : k == "duplex" ? caps.CanDuplex && (bool)r[k]! : r["papers"]!.AsArray().Any(n => n!.ToString() == k), IsEnabled = k == "allowColour" ? caps.SupportsColor : k != "duplex" || caps.CanDuplex };
            c.Children.Add(check); checks[k] = check;
        }
        Btn(c, "Save rates", async () =>
        {
            var next = r.DeepClone();
            foreach (var entry in inputs) next[entry.Key] = decimal.ToInt32(decimal.Round(decimal.Parse(entry.Value.Text) * (entry.Key.StartsWith("max") ? 1 : 100)));
            foreach (var k in new[] { "allowColour", "duplex" }) next[k] = checks[k].IsChecked == true;
            next["papers"] = new JsonArray(papers.Where(k => checks[k].IsChecked == true).Select(k => (JsonNode)JsonValue.Create(k)!).ToArray());
            await api.Call("settings", new { name = model.Shop["name"], address = model.Shop["address"], owner = model.Shop["owner"], phone = model.Shop["phone"]?.ToString() ?? "", rates = next });
            model.Shop = await api.Call("me"); ShowTab("Shop QR");
        }, true);
    }
    void Printers()
    {
        Btn(main, "Refresh printers", () => { ShowTab(tab); return Task.CompletedTask; });
        foreach (var p in PrintEngine.Installed())
        {
            var c = Card(main); c.Children.Add(Text(p + (printer == p ? "   •   Default" : ""), 18, "#142850", true));
            try
            {
                var caps = PrintEngine.Settings(p); using var queue = PrintEngine.Queue(p);
                c.Children.Add(Text((queue?.QueueStatus.ToString() ?? "Unknown") + "    /    " + string.Join(", ", PrintEngine.Papers(caps)) + "    /    " + (caps.SupportsColor ? "Colour" : "B&W") + "    /    " + (caps.CanDuplex ? "Duplex" : "Simplex")));
                Btn(c, "Choose printer & configure rates", () => { SetPrinter(p); ShowTab("Pricing"); return Task.CompletedTask; }, true);
            }
            catch (Exception e) { c.Children.Add(Text(e.Message)); }
        }
    }
    void SetPrinter(string p) { printer = p; File.WriteAllText(Path.Combine(Api.Home, "printer.txt"), p); }
    void Qr()
    {
        var c = Card(main); c.Children.Add(Text(model.Shop["name"] + "   /   Scan to print", 22, "#10214A", true));
        using var data = QRCodeGenerator.GenerateQrCode(model.Link, QRCodeGenerator.ECCLevel.Q);
        var png = new PngByteQRCode(data).GetGraphic(12); var svg = new SvgQRCode(data).GetGraphic(12);
        var image = Bitmap(png); c.Children.Add(new Image { Source = image, Width = 252, Height = 252, HorizontalAlignment = HorizontalAlignment.Left }); c.Children.Add(Text(model.Link)); var row = Row(c);
        Btn(row, "Copy link", () => { Clipboard.SetText(model.Link); return Task.CompletedTask; });
        Btn(row, "Open", () => Open(model.Link));
        foreach (var type in new[] { "png", "svg" }) Btn(row, "Save " + type.ToUpper(), () => { var dlg = new Microsoft.Win32.SaveFileDialog { FileName = "PrintPe-" + model.Code + "." + type }; if (dlg.ShowDialog() == true) { if (type == "png") File.WriteAllBytes(dlg.FileName, png); else File.WriteAllText(dlg.FileName, svg); } return Task.CompletedTask; });
        Btn(row, "Print poster / PDF", () =>
        {
            var dlg = new PrintDialog(); if (dlg.ShowDialog() == true)
            {
                var poster = new StackPanel { Width = dlg.PrintableAreaWidth, Background = Brushes.White };
                foreach (var s in new[] { "PrintPe", model.Shop["name"]!.ToString(), "Scan to Print", "", "1. Scan the QR code    2. Upload    3. Pay at the counter", "PDF  •  JPEG  •  PNG  •  WebP" })
                {
                    if (s == "") poster.Children.Add(new Image { Source = image, Width = dlg.PrintableAreaWidth * .62 }); else { var t = Text(s, s == "PrintPe" ? 46 : s == "Scan to Print" ? 36 : 20, "#164DED", true); t.TextAlignment = TextAlignment.Center; poster.Children.Add(t); }
                }
                poster.Measure(new Size(dlg.PrintableAreaWidth, dlg.PrintableAreaHeight)); poster.Arrange(new Rect(poster.DesiredSize)); dlg.PrintVisual(poster, "PrintPe shop poster");
            }
            return Task.CompletedTask;
        }, true);
        Btn(c, "Replace QR and revoke old link", async () => { if (MessageBox.Show("The old poster will stop working. Replace it?", "Replace QR", MessageBoxButton.YesNo) == MessageBoxResult.Yes) { await api.Call("rotate"); model.Shop = await api.Call("me"); ShowTab(tab); } });
    }
    static BitmapImage Bitmap(byte[] bytes) { using var stream = new MemoryStream(bytes); var image = new BitmapImage(); image.BeginInit(); image.CacheOption = BitmapCacheOption.OnLoad; image.StreamSource = stream; image.EndInit(); image.Freeze(); return image; }
}
