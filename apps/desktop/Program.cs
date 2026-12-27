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
        if (args.Length==1 && args[0]=="--test-direct" && new Uri(Api.Origin).IsLoopback &&
            Environment.GetEnvironmentVariable("PRINTPE_DATA") is string testDir &&
            Path.GetFileName(testDir).StartsWith("rtc-") && !Directory.Exists(Api.Home))
            return SelfTest.Direct();
        if (args.Length == 2 && args[0].StartsWith("--capture-"))
        {
            var appTest = new Application();
            var window = new Shell();
            window.CaptureLogin(args[1],args[0]);
            window.Close();
            return 0;
        }
        var profile = Api.Home.ToUpperInvariant() + "|" + Api.Origin;
        var key = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(profile)));
        using var activate = new System.Threading.EventWaitHandle(false,
            System.Threading.EventResetMode.AutoReset, @"Local\PrintPe-" + key, out var first);
        if (!first) { activate.Set(); return 0; }
        var app = new Application();
        var shell = new Shell();
        var listener = System.Threading.ThreadPool.RegisterWaitForSingleObject(activate,
            (_, _) => shell.Dispatcher.InvokeAsync(shell.Reopen), null, -1, false);
        try { return app.Run(shell); }
        finally { listener.Unregister(null); }
    }
}
public sealed class ShopModel
{
    public JsonNode Shop = new JsonObject(); public JsonArray Orders = new();
    public string Code => Shop["code"]!.ToString();
    public bool Online => (bool)Shop["accepting"]!;
    public string Link => Api.Origin + (Shop["slug"] is JsonNode slug ? "/"+slug : "/shop/"+Code);
    public string Poster => Link+"?qr="+Code;
    public IEnumerable<JsonNode> Live => Orders.OfType<JsonNode>().Where(x => !new[] { "Completed", "Cancelled", "Rejected", "Expired" }.Contains(x["status"]!.ToString()));
    public static DateTime Date(JsonNode o) => DateTimeOffset.FromUnixTimeMilliseconds((long)o["created"]!).ToOffset(TimeSpan.FromHours(5.5)).DateTime;
    public static string Money(long p) => "₹" + (p / 100m).ToString("N2", CultureInfo.GetCultureInfo("en-IN"));
}
public partial class Shell : Window
{
    DirectReceiver? receiver;
    readonly Api api = new(); readonly ShopModel model = new();
    readonly StackPanel main = new(), nav = new() { Background = Brush("#151515") };
    readonly TextBlock info = Text("", 13), connection = Text("", 13);
    readonly DispatcherTimer timer = new() { Interval = TimeSpan.FromSeconds(6) };
    bool busy, polling; string tab = "Dashboard", printer = "", query = "";
    DateTime heartbeat; int failures;
    readonly System.Windows.Forms.NotifyIcon tray = new() { Icon = System.Drawing.Icon.ExtractAssociatedIcon(Environment.ProcessPath!), Text = "PrintPe", Visible = true };
    static SolidColorBrush Brush(string c) => new((Color)ColorConverter.ConvertFromString(c));
    static TextBlock Text(string s, double size = 15, string colour = "#19191B", bool bold = false) => new() { Text = s, FontSize = size, Foreground = Brush(colour), TextWrapping = TextWrapping.Wrap, FontWeight = bold ? FontWeights.SemiBold : FontWeights.Normal, Margin = new Thickness(0, 5, 0, 6) };
    static TextBox Field(Panel p, string label, string value = "", double width = 400)
    {
        p.Children.Add(Text(label, 13, "#19191B", true)); var input = new TextBox { Text = value, Padding = new Thickness(10, 8, 10, 8), Width = width, FontSize = 15, HorizontalAlignment = HorizontalAlignment.Left, BorderBrush = Brush("#DEDEDE"), Margin = new Thickness(0, 0, 12, 6) };
        p.Children.Add(input); return input;
    }
    Button Btn(Panel p, string label, Func<Task> click, bool primary = false, bool menu = false)
    {
        var b=new Button{Content=label,HorizontalAlignment=HorizontalAlignment.Left,Margin=new Thickness(0,4,8,4)};
        if(primary){b.Background=(Brush)Resources["Ink"];b.Foreground=Brushes.White;b.BorderBrush=(Brush)Resources["Ink"];}
        b.Click += async (_, _) => await Guard(click); p.Children.Add(b); return b;
    }
    static WrapPanel Row(Panel p) { var row = new WrapPanel(); p.Children.Add(row); return row; }
    StackPanel Card(Panel p, double width = double.NaN)
    {
        var col = new StackPanel(); p.Children.Add(new Border { Style=(Style)Resources["PanelCard"], Margin = new Thickness(0, 6, 10, 6), Padding = new Thickness(18), Width = width, Child = col }); return col;
    }
    async Task Guard(Func<Task> action)
    {
        if (busy) return; busy = true; info.Text = "";
        try { await action(); } catch (Exception ex) { info.Text = ex.Message; } finally { busy = false; }
    }
    public Shell()
    {
        Resources.MergedDictionaries.Add(new ResourceDictionary{Source=new Uri("/PrintPe;component/Theme.xaml",UriKind.Relative)});
        Title = "PrintPe   •   Print shop"; Width = 1140; Height = 790; MinWidth = 850; MinHeight = 620; WindowStartupLocation = WindowStartupLocation.CenterScreen; Background = Brush("#F1F1F1"); FontFamily = new FontFamily("Segoe UI");
        if(new Uri(Api.Origin).IsLoopback) {
            Title = "PrintPe   •   Local demo";
            tray.Text = "PrintPe · Local demo";
        }
        var grid = new DockPanel(); Content = grid; var rail=new ScrollViewer{Content=nav,Width=183,VerticalScrollBarVisibility=ScrollBarVisibility.Auto};DockPanel.SetDock(rail,Dock.Left);grid.Children.Add(rail);
        var bar = new StackPanel { Margin = new Thickness(30, 6, 30, 0) }; bar.Children.Add(connection); info.Foreground = Brush("#BF3127"); bar.Children.Add(info);
        DockPanel.SetDock(bar, Dock.Top); grid.Children.Add(bar);
        if(new Uri(Api.Origin).IsLoopback) {
            var notice = new Border { Background=Brush("#FFF1E5"), CornerRadius=new CornerRadius(9), Margin=new Thickness(30,0,30,12), Padding=new Thickness(14,8,14,8), Child=Text("Local demo   •   Sample files only. Printer jobs still reach Windows.",13,"#853C09",true) };
            DockPanel.SetDock(notice,Dock.Top);grid.Children.Add(notice);
        }
        main.Margin = new Thickness(30, 0, 26, 30);
        grid.Children.Add(new ScrollViewer { Content = main, VerticalScrollBarVisibility = ScrollBarVisibility.Auto });
        Loaded += async (_, _) => { signedBody=grid; await Guard(RestoreSession); };
        timer.Tick += async (_, _) => await Poll();
        tray.DoubleClick += (_, _) => Reopen();
        StateChanged += (_, _) => { if (WindowState == WindowState.Minimized) Hide(); };
        Closed += (_, _) => { timer.Stop(); receiver?.Dispose(); tray.Dispose(); };
    }
    DockPanel? signedBody;
    public void Reopen()
    {
        Show();
        if(WindowState==WindowState.Minimized) WindowState=WindowState.Normal;
        Activate();
    }
    async Task RestoreSession()
    {
        var panel=new StackPanel { Width=390, VerticalAlignment=VerticalAlignment.Center };
        Content=panel;
        panel.Children.Add(Brand());
        var status=Text("Restoring your shop…",18);
        panel.Children.Add(status);
        try {
            if(!api.Restore()){ Login(); return; }
            await Enter();
        } catch(Exception ex) {
            status.Text="Could not reconnect to your shop.";
            panel.Children.Add(Text(ex.Message,14,"#992B00"));
            Btn(panel,"Retry connection",RestoreSession,true);
            Btn(panel,"Sign in again",()=>{Login();return Task.CompletedTask;});
        }
    }
    StackPanel Brand(){
        var panel=new StackPanel{Orientation=Orientation.Horizontal};
        panel.Children.Add(new System.Windows.Shapes.Path{Fill=(Brush)Resources["Orange"],Data=Geometry.Parse("M1,1 L18,1 Q21,1 21,4 L21,21 Z"),Margin=new Thickness(0,10,8,0)});
        var title=Text("PrintPe",22,"#19191B");title.FontFamily=(FontFamily)Resources["Display"];panel.Children.Add(title);return panel;
    }
    void Sidebar(bool signed)
    {
        if(signedBody!=null)Content=signedBody;
        Background=Brush("#F1F1F1");
        nav.Children.Clear();nav.Background=Background;
        var row=new StackPanel{Margin=new Thickness(12,18,6,4)};nav.Children.Add(row);
        var logo=Brand();logo.Margin=new Thickness(0,6,30,0);row.Children.Add(logo);
        foreach(var t in new[]{"Dashboard","Live orders","Print queue","Order history","Printers","Pricing","Shop QR","Reports","Settings","Help & support"}){
            var b=Btn(row,t,()=>{ShowTab(t);return Task.CompletedTask;},false,true);


            b.HorizontalAlignment=HorizontalAlignment.Stretch;b.HorizontalContentAlignment=HorizontalAlignment.Left;b.Background=tab==t?Brushes.White:Background;b.Padding=new Thickness(12,10,8,10);
            b.BorderBrush=(Brush)Resources["Orange"];b.BorderThickness=new Thickness(tab==t?3:0,0,0,0);
        }
        Btn(row,"Sign out",async()=>{timer.Stop();try{await Heart(false);}finally{receiver?.Dispose(); receiver=null;api.Logout();model.Orders=new();Login();}},true);
    }
    void Login(string mode="login")
    {
        timer.Stop();signedBody??=(DockPanel)Content;
        var root=new DockPanel{Background=Brushes.White};Content=root;Background=Brushes.White;
        var split=new Grid{Margin=new Thickness(12)};root.Children.Add(split);
        split.ColumnDefinitions.Add(new ColumnDefinition{Width=new GridLength(56,GridUnitType.Star)});
        split.ColumnDefinitions.Add(new ColumnDefinition{Width=new GridLength(44,GridUnitType.Star)});
        var left=new StackPanel{VerticalAlignment=VerticalAlignment.Center,Margin=new Thickness(48,0,0,0)};
        left.Children.Add(Brand());
        foreach(var word in new[]{"Printing","made","effortless."}){
            var line=Text(word,70,word=="effortless."?"#FF660E":"#19191B");
            line.FontFamily=(FontFamily)Resources["Display"];line.Margin=new Thickness(0);left.Children.Add(line);
        }
        left.Children.Add(Text("Scan. Upload. Print.",16,"#555555"));
        split.Children.Add(new Border{CornerRadius=new CornerRadius(16),Background=(Brush)Resources["Paper"],Child=left});
        var form=new StackPanel{Width=314,VerticalAlignment=VerticalAlignment.Center};
        var scroll=new ScrollViewer{Content=form,VerticalScrollBarVisibility=ScrollBarVisibility.Auto,VerticalContentAlignment=VerticalAlignment.Center};Grid.SetColumn(scroll,1);split.Children.Add(scroll);
        bool join=mode=="join", reset=mode=="reset";
        void Center(string v,int size,string colour){var t=Text(v,size,colour,size>20);t.TextAlignment=TextAlignment.Center;form.Children.Add(t);}
        Center(join?"Create your account":reset?"Reset your password":"Welcome back",25,"#19191B");
        Center(join?"Register your print shop with a business email.":reset?"Enter your email to request a reset link.":"Sign in to your PrintPe workspace.",13,"#555555");
        var msg=Text("",12,"#992B00");form.Children.Add(msg);
        Control Input(string label,bool secure=false){
            form.Children.Add(Text(label,13,"#19191B"));
            Control field=secure?new PasswordBox():new TextBox();field.Foreground=Brushes.Black;field.Background=Brush("#F1F1F1");field.Padding=new Thickness(12,11,12,11);field.BorderThickness=new Thickness(0);field.FontSize=14;field.Margin=new Thickness(0,0,0,10);
            field.Resources.Add(typeof(Border),new Style(typeof(Border)){Setters={new Setter(Border.CornerRadiusProperty,new CornerRadius(6))}});
            form.Children.Add(field);return field;
        }
        var email=(TextBox)Input("Business email");
        var pass=reset?null:(PasswordBox)Input("Password",true);
        var confirm=join?(PasswordBox)Input("Confirm password",true):null;
        var submit=Btn(form,join?"Create account":reset?"Send reset link":"Sign in",async()=>{
            try{
                if(reset){await api.Reset(email.Text.Trim());msg.Text="Reset requested. Check your email.";return;}
                if(join&&(pass!.Password.Length<8||pass.Password!=confirm!.Password)){msg.Text="Use at least eight characters and matching passwords.";return;}
                await api.SignIn(email.Text.Trim(),pass!.Password,join);await Enter();
            }catch(System.Net.Http.HttpRequestException){
                msg.Text=new Uri(Api.Origin).IsLoopback
                    ? "Local demo unavailable. Run Start PrintPe.cmd and try again."
                    : "Can't reach PrintPe. Check your internet connection and try again.";
            }catch(TaskCanceledException){msg.Text="The request timed out. Please try again.";}
            catch(Exception ex){msg.Text=ex.Message switch {
                "EMAIL_EXISTS"=>"This email is registered. Sign in or reset your password.",
                "INVALID_EMAIL"=>"Enter a valid email address.",
                "INVALID_LOGIN_CREDENTIALS" or "EMAIL_NOT_FOUND" or "INVALID_PASSWORD"=>"Check your email and password and try again.",
                _=>ex.Message
            };}
        });submit.Background=(Brush)Resources["Ink"];submit.Foreground=Brushes.White;submit.Width=314;submit.IsDefault=true;submit.Margin=new Thickness(0,12,0,8);
        void Link(string title,string next){var b=Btn(form,title,()=>{Login(next);return Task.CompletedTask;});b.Background=Brushes.White;b.Foreground=Brushes.Black;b.Width=314;}
        if(!join&&!reset){Link("Register a new shop","join");Link("Forgot password?","reset");}else Link("Back to sign in","login");
        Center(new Uri(Api.Origin).IsLoopback?"Local pilot · Use generated files only":"PrintPe Desktop",11,"#555555");
    }
    public void CaptureLogin(string output,string mode)
    {
        Login(); if(mode=="--capture-dashboard"){model.Shop=JsonNode.Parse("""{"accepting":false,"code":"PPTEST"}""")!;ShowTab("Dashboard");}
        var body = (DockPanel)Content;
        body.Background = Background;
        body.Measure(new Size(1100, 680)); body.Arrange(new Rect(0, 0, 1100, 680)); body.UpdateLayout();
        var bmp = new RenderTargetBitmap(1100, 680, 96, 96, PixelFormats.Pbgra32);
        bmp.Render(body);
        var encoder = new PngBitmapEncoder(); encoder.Frames.Add(BitmapFrame.Create(bmp));
        using var fs = new FileStream(output, FileMode.Create); encoder.Save(fs);
    }
    async Task Enter()
    {
        model.Shop = await api.Call("me");
        if (!(bool)model.Shop["registered"]!) { Content=signedBody;Background=Brush("#F1F1F1");nav.Children.Clear(); Profile(true); return; }
        var list = PrintEngine.Installed();
        var pref = Path.Combine(Api.Home, "printer.txt");
        printer = File.Exists(pref) ? File.ReadAllText(pref) : "";
        if (!list.Contains(printer)) printer = new System.Drawing.Printing.PrinterSettings().PrinterName;
        await Heart(null); model.Orders = (await api.Call("queue")).AsArray(); ShowTab("Dashboard"); timer.Start();
    }
    async Task Heart(bool? accepting)
    {
        if(receiver==null && accepting!=false){
            var next=new DirectReceiver(api);
            try{await next.Start(this); receiver=next;}
            catch{next.Dispose();throw new Exception("Direct transfer could not start. Check Microsoft Edge WebView2 Runtime and reopen PrintPe.");}
        }
        bool printerReady=false;
        try{
            using var q=PrintEngine.Queue(printer);q?.Refresh();
            printerReady=PrintEngine.Settings(printer).IsValid && q!=null && !q.IsOffline && !q.IsInError && !q.IsPaperJammed && !q.IsOutOfPaper && !q.IsPaused;
        }catch{printerReady=false;}
        async Task<JsonNode> Beat(bool takeover)=>await api.Call("heartbeat",new{device=Environment.MachineName,accepting,receiver=receiver?.Id,printer,printerReady,appVersion="0.2.1",takeover});
        JsonNode answer;
        try{answer=await Beat(false);}
        catch(Exception e) when(e.Message.Contains("Another computer")){
            if(accepting==false || timer.IsEnabled || !Confirm("Switch the active counter to this PC? Existing files remain on the original PC. Check pending jobs there before reassigning.")){
                timer.Stop();receiver?.Dispose();receiver=null;connection.Text="Counter inactive · Reopen PrintPe to reconnect.";throw;
            }
            answer=await Beat(true);
        }
         model.Shop["accepting"] = (bool)answer["accepting"]!; heartbeat = DateTime.UtcNow;
        connection.Text = model.Shop["name"] + "    /    Connected    •    " + (model.Online ? (printerReady?"Receiving files directly on this PC":"Printer unavailable") : "Paused") + "    /    " + Api.Origin;
    }
    async Task Poll()
    {
        if (busy || polling) return; polling = true;
        try
        {
            if ((DateTime.UtcNow - heartbeat).TotalSeconds > 35) await Heart(null);
            if(!timer.IsEnabled)return;
            if(model.Online && receiver!=null) await receiver.Poll();
            var orders = (await api.Call("queue")).AsArray();
            DirectReceiver.Sweep(orders);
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
        tab = name; Sidebar(true); main.Children.Clear(); var h=Text(name=="Dashboard"?"Order management":name,30,"#19191B");h.FontFamily=(FontFamily)Resources["Display"];main.Children.Add(h);
        switch (name)
        {
            case "Settings": Profile(false); break;
            case "Pricing": Pricing(); break;
            case "Shop QR": Qr(); break;
            case "Printers": Printers(); break;
            case "Print queue": QueueView();break;
            case "Reports": Reports(); break;
            case "Help & support":
                main.Children.Add(Text("1   Choose a printer and check its capabilities.\n2   Set your rates and supported options in Pricing.\n3   Display your Shop QR, then start accepting orders.\n4   Collect payment, approve the print and check the output before marking it ready.\n\nIf printing was interrupted, inspect the printer and Windows queue before reconciling. Never retry an uncertain job automatically.\n\nPrintPe 0.2.1"));
                Btn(main, "Check for updates", async () => { var r = await api.Call("release"); MessageBox.Show("Installed 0.2.1   •   Available " + r["version"] + "\nUse the download page for manual updates."); });
                Btn(main, "Open support", () => Open(Api.Origin + "/support")); break;
            case "Dashboard":
                main.Children.Add(Text("Monitor today’s orders, payments and fulfilment.",14,"#535353"));var actions = Row(main);Btn(actions,"Export CSV",()=>Export(Today()));Btn(actions,"View reports",()=>{ShowTab("Reports");return Task.CompletedTask;});
                Btn(actions, model.Online ? "Pause orders" : "Start accepting orders", async () => { if (!model.Online && !PrintEngine.Settings(printer).IsValid) throw new Exception("Choose a valid printer first."); await Heart(!model.Online); ShowTab(tab); }, true);
                Btn(actions, "Open shop link", () => Open(model.Link));
                Metrics(Today()); Orders(model.Orders.OfType<JsonNode>()); break;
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
        main.Children.Clear(); main.Children.Add(Text(create ? "Set up your shop" : "Shop details", 28, "#151515", true));
        main.Children.Add(Text("Customers see your shop name, address and hours on your shop page.",14,"#53535B"));
        var c = Card(main); var s = model.Shop;
        c.Children.Add(Text("Business details",17,"#19191B",true));
        var name = Field(c, "Shop name", s["name"]?.ToString() ?? ""); var owner = Field(c, "Owner", s["owner"]?.ToString() ?? "");
        var address = Field(c, "Address, city, state and PIN code", s["address"]?.ToString() ?? ""); var phone = Field(c, "Business phone (optional)", s["phone"]?.ToString() ?? "");
        c = Card(main);
        c.Children.Add(Text("Shop page and search",17,"#19191B",true));
        var username=s["slug"]==null?Field(c,"Website username · 3–32 letters, numbers or hyphens"):null;
        var city=Field(c,"City · shown in shop search",s["city"]?.ToString()??"");
        var hours=Field(c,"Opening hours · shown to customers",s["hours"]?.ToString()??"");
        var invite=create && !new Uri(Api.Origin).IsLoopback ? Field(c,"Beta invitation") : null;
        if(username!=null)Btn(c,"Check website availability",async()=>{
            var r=await api.Call("available",new{slug=username.Text});
            MessageBox.Show((bool)r["available"]!?"Available":"Already taken");
        });
        if(username==null)c.Children.Add(Text(model.Link,14,"#A63F00"));
        Btn(c, create ? "Register and choose printer" : "Save changes", async () =>
        {
            var slug=username?.Text.Trim().ToLowerInvariant();
            if(string.IsNullOrWhiteSpace(name.Text)||string.IsNullOrWhiteSpace(owner.Text)||string.IsNullOrWhiteSpace(address.Text))
                throw new Exception("Enter a shop name, owner and address.");
            if(create && string.IsNullOrWhiteSpace(city.Text))throw new Exception("Enter the city customers will search for.");
            if(invite!=null && string.IsNullOrWhiteSpace(invite.Text))throw new Exception("Enter your beta invitation to register this shop.");
            if(username!=null&&string.IsNullOrEmpty(slug))throw new Exception("Enter a website username.");
            if(!create&&username!=null)await api.Call("username",new{slug});
            await api.Call(create ? "register" : "settings", new { slug, city=city.Text.Trim(),hours=hours.Text.Trim(),invite=invite?.Text.Trim(),name = name.Text, owner = owner.Text, address = address.Text, phone = phone.Text, rates = s["rates"] });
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
        var extra=new Dictionary<string,TextBox>();
        var prices=Row(c);
        foreach(var paper in papers){
            var column=new StackPanel();prices.Children.Add(column);
            extra[paper]=Field(column,paper+" extra / sheet (₹)",((r["extraPerSheet"]?[paper]?.GetValue<int>()??0)/100m).ToString(),160);
        }
        Btn(c, "Save rates", async () =>
        {
            var next = r.DeepClone();
            var charges=new JsonObject();
            foreach(var entry in extra)charges[entry.Key]=decimal.ToInt32(decimal.Round(decimal.Parse(entry.Value.Text)*100));
            next["extraPerSheet"]=charges;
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
            var c = Card(main); c.Children.Add(Text(p + (printer == p ? "   •   Default" : ""), 18, "#19191B", true));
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
        var c = Card(main); c.Children.Add(Text(model.Shop["name"] + "   /   Scan to print", 22, "#151515", true));
        using var data = QRCodeGenerator.GenerateQrCode(model.Poster, QRCodeGenerator.ECCLevel.Q);
        var png = new PngByteQRCode(data).GetGraphic(12); var svg = new SvgQRCode(data).GetGraphic(12);
        var image = Bitmap(png); c.Children.Add(new Image { Source = image, Width = 252, Height = 252, HorizontalAlignment = HorizontalAlignment.Left }); c.Children.Add(Text(model.Link)); var row = Row(c);
        Btn(row, "Copy link", () => { Clipboard.SetText(model.Link); return Task.CompletedTask; });
        Btn(row, "Open", () => Open(model.Link));
        foreach (var type in new[] { "png", "svg" }) Btn(row, "Save " + type.ToUpper(), () => { var dlg = new Microsoft.Win32.SaveFileDialog { FileName = "PrintPe-" + model.Code + "." + type }; if (dlg.ShowDialog() == true) { if (type == "png") File.WriteAllBytes(dlg.FileName, png); else File.WriteAllText(dlg.FileName, svg); } return Task.CompletedTask; });
        Btn(row,"Save A4 poster PDF",()=>{ExportSheet("PrintPe-"+model.Code,Sheet(model.Shop["name"]!.ToString(),new[]{"Scan. Upload. Print.",model.Link,"Review the price and pay at the counter."},image));return Task.CompletedTask;});
        Btn(row, "Print poster / PDF", () =>
        {
            var dlg = new PrintDialog(); if (dlg.ShowDialog() == true)
            {
                var poster = new StackPanel { Width = dlg.PrintableAreaWidth, Background = Brushes.White };
                foreach (var s in new[] { "PrintPe", model.Shop["name"]!.ToString(), "Scan to Print", "", "1. Scan the QR code    2. Upload    3. Pay at the counter", "PDF  •  JPEG  •  PNG  •  WebP" })
                {
                    if (s == "") poster.Children.Add(new Image { Source = image, Width = dlg.PrintableAreaWidth * .62 }); else { var t = Text(s, s == "PrintPe" ? 46 : s == "Scan to Print" ? 36 : 20, "#171717", true); t.TextAlignment = TextAlignment.Center; poster.Children.Add(t); }
                }
                poster.Measure(new Size(dlg.PrintableAreaWidth, dlg.PrintableAreaHeight)); poster.Arrange(new Rect(poster.DesiredSize)); dlg.PrintVisual(poster, "PrintPe shop poster");
            }
            return Task.CompletedTask;
        }, true);
        Btn(c, "Replace QR and revoke old poster", async () => { if (MessageBox.Show("The old poster will stop working. Replace it?", "Replace QR", MessageBoxButton.YesNo) == MessageBoxResult.Yes) { await api.Call("rotate"); model.Shop = await api.Call("me"); ShowTab(tab); } });
    }
    static BitmapImage Bitmap(byte[] bytes) { using var stream = new MemoryStream(bytes); var image = new BitmapImage(); image.BeginInit(); image.CacheOption = BitmapCacheOption.OnLoad; image.StreamSource = stream; image.EndInit(); image.Freeze(); return image; }
}
