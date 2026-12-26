using System;
using System.Linq;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Collections.Generic;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using System.Globalization;
using System.Text;

namespace PrintPe;

public partial class Shell
{
    static DateTime Now => DateTimeOffset.UtcNow.ToOffset(TimeSpan.FromHours(5.5)).DateTime;
    IEnumerable<JsonNode> Today() => model.Orders.OfType<JsonNode>().Where(o => ShopModel.Date(o).Date == Now.Date);
    void Metrics(IEnumerable<JsonNode> orders)
    {
        var list = orders.ToList(); var done = list.Where(o => o["status"]!.ToString() == "Completed").ToList();
        var docs = done.SelectMany(o => o["docs"]!.AsArray().OfType<JsonNode>()).ToList();
        int Pages(string ink) => docs.Where(d => d["options"]!["ink"]!.ToString() == ink).Sum(d => d["pages"]!.AsArray().Count * (int)d["options"]!["copies"]!);
        var row = Row(main);
        foreach (var (label, value) in new[] { ("Orders", list.Count.ToString()), ("Pending", list.Count(o => o["status"]!.ToString() == "Pending approval").ToString()), ("Completed", done.Count.ToString()), ("Revenue", ShopModel.Money(done.Sum(o => (long)o["total"]!))), ("B&W pages", Pages("bw").ToString()), ("Colour pages", Pages("colour").ToString()), ("Failed", list.Count(o => o["status"]!.ToString() == "Failed").ToString()), ("Printers", PrintEngine.Installed().Length.ToString()) })
        {
            var card = Card(row, 174); card.Children.Add(Text(label, 14, "#536780")); card.Children.Add(Text(value, 22, "#164DED", true));
        }
    }
    void Reports()
    {
        main.Children.Add(Text("India time    /    Based on the latest 200 orders. Revenue includes completed orders only."));
        var options = new ComboBox { ItemsSource = new[] { "Today", "Last 7 days", "This month" }, SelectedIndex = 0, Width = 220, HorizontalAlignment = HorizontalAlignment.Left, Padding = new Thickness(8) }; main.Children.Add(options);
        void Render()
        {
            while (main.Children.Count > 3) main.Children.RemoveAt(3);
            var start = options.SelectedIndex switch { 1 => Now.Date.AddDays(-6), 2 => new DateTime(Now.Year, Now.Month, 1), _ => Now.Date };
            var orders = model.Orders.OfType<JsonNode>().Where(o => ShopModel.Date(o) >= start).ToList(); Metrics(orders);
            foreach (var group in orders.Where(o => o["status"]!.ToString() == "Completed").GroupBy(o => o["payment"]!.ToString())) main.Children.Add(Text(group.Key + "   •   " + ShopModel.Money(group.Sum(o => (long)o["total"]!))));
            Btn(main, "Export CSV", () => Export(orders));
        }
        options.SelectionChanged += (_, _) => Render(); Render();
    }
    Task Export(IEnumerable<JsonNode> rows)
    {
        var dlg = new Microsoft.Win32.SaveFileDialog { FileName = "PrintPe-orders.csv", Filter = "CSV|*.csv" };
        if (dlg.ShowDialog() == true) File.WriteAllLines(dlg.FileName, new[] { "Pickup,Created IST,Status,Payment,Amount INR" }.Concat(rows.Select(o => string.Join(",", o["pickup"], ShopModel.Date(o).ToString("yyyy-MM-dd HH:mm"), o["status"], o["payment"], ((long)o["total"]! / 100m).ToString(CultureInfo.InvariantCulture)))), Encoding.UTF8);
        return Task.CompletedTask;
    }
    void Orders(IEnumerable<JsonNode> orders)
    {
        if (!orders.Any()) { var empty = Card(main); empty.Children.Add(Text("No orders here yet", 20, "#173D89", true)); empty.Children.Add(Text("New orders appear when customers submit files through your shop QR.")); return; }
        foreach (var o in orders)
        {
            var c = Card(main); var status = o["status"]!.ToString(); var id = o["id"]!.ToString(); var docs = o["docs"]!.AsArray();
            c.Children.Add(Text(o["pickup"] + "    •    " + status + "     " + ShopModel.Money((long)o["total"]!), 20, "#143FA8", true));
            c.Children.Add(Text(ShopModel.Date(o).ToString("dd MMM yyyy, hh:mm tt") + " IST     " + o["customer"] + "     " + (o["payment"]!.ToString() == "" ? "Unpaid" : "Paid • " + o["payment"]), 14));
            foreach (var d in docs.OfType<JsonNode>())
            {
                var s = d["options"]!; c.Children.Add(Text(d["name"] + "    /    " + s["paper"] + "    /    " + s["ink"] + "    /    " + s["sides"] + "    /    " + s["copies"] + " copies    /    " + s["range"] + "    /    " + d["sheets"] + " sheets    /    " + ShopModel.Money((long)d["total"]!), 14, "#50607D"));
            }
            if (o["spool"] != null) c.Children.Add(Text(o["spool"]!.ToString(), 12));
            if (new[] { "Completed", "Cancelled", "Rejected", "Expired" }.Contains(status)) continue;
            var actions = Row(c);
            async Task Change(string action, string? method = null)
            {
                await api.Call("action", new { id, action, method, job = o["job"]?.ToString() }); await RefreshOrders();
            }
            Btn(actions, "Preview", () => Preview(o));
            if (status == "Pending approval" || status == "Failed")
            {
                if (o["payment"]!.ToString() == "")
                {
                    foreach (var method in new[] { "Cash", "UPI", "Other" }) Btn(actions, "Paid • " + method, async () => { if (Confirm("Confirm receipt of " + ShopModel.Money((long)o["total"]!) + " by " + method + "?")) await Change("Paid", method); }, method == "Cash");
                }
                else
                {
                    var printers = new ComboBox { ItemsSource = PrintEngine.Installed(), SelectedItem = printer, MinWidth = 170, Padding = new Thickness(7), Margin = new Thickness(3, 5, 10, 5) }; actions.Children.Add(printers);
                    Btn(actions, status == "Failed" ? "Retry after inspection" : "Approve & print", async () =>
                    {
                        var selected = printers.SelectedItem?.ToString() ?? throw new Exception("Select a printer.");
                        if (Confirm("Print " + o["pickup"] + " on " + selected + "?" + (status == "Failed" ? " Check that no pages already printed. Retrying sends every file again." : ""))) await Send(o, selected);
                    }, true);
                }
                Btn(actions, status == "Failed" ? "Cancel" : "Reject", async () => { if (Confirm("Close this order and delete its files? Settle any payment at the counter.")) await Change(status == "Failed" ? "Cancelled" : "Rejected"); });
            }
            if (status == "Printing" || status == "Failed")
            {
                Btn(actions, "Confirm already sent", async () => { if (Confirm("Have you checked the Windows print queue and confirmed submission?")) await Change("Sent to printer"); });
                if (status == "Printing") Btn(actions, "Report failure", async () => { if (Confirm("Confirm the print attempt has stopped. Inspect the printer before retrying.")) await Change("Failed"); });
            }
            if (status == "Sent to printer") Btn(actions, "Mark ready for pickup", () => Change("Ready for pickup"), true);
            if (status == "Ready for pickup") Btn(actions, "Complete pickup", () => Change("Completed"), true);
        }
    }
    static bool Confirm(string message) => MessageBox.Show(message, "PrintPe", MessageBoxButton.YesNo, MessageBoxImage.Question) == MessageBoxResult.Yes;
    async Task RefreshOrders() { model.Orders = (await api.Call("queue")).AsArray(); ShowTab(tab); }
    async Task Preview(JsonNode order)
    {
        var docs = order["docs"]!.AsArray(); var win = new Window { Title = "PrintPe   /   " + order["pickup"], Owner = this, Width = 700, Height = 760, WindowStartupLocation = WindowStartupLocation.CenterOwner };
        var panel = new DockPanel(); win.Content = panel; var top = new WrapPanel(); DockPanel.SetDock(top, Dock.Top); panel.Children.Add(top);
        var image = new Image { Stretch = System.Windows.Media.Stretch.Uniform }; panel.Children.Add(image);
        var select = new ComboBox { Width = 580, Padding = new Thickness(10) }; top.Children.Add(select);
        var pages = docs.SelectMany((d, i) => d!["pages"]!.AsArray().Select(p => (doc: i, page: (int)p!, label: d["name"] + " • Page " + p))).ToList();
        select.ItemsSource = pages.Select(x => x.label).ToList(); select.SelectedIndex = 0;
        async Task Render()
        {
            try
            {
                select.IsEnabled = false; var p = pages[select.SelectedIndex]; var d = docs[p.doc]!; var data = await api.Fetch(order["id"]!.ToString(), p.doc, d);
                using var source = new PrintEngine.Source(); await source.Load(data, d); using var b = await source.Render(p.page, 1300); using var buffer = new MemoryStream(); b.Save(buffer, System.Drawing.Imaging.ImageFormat.Png); image.Source = Bitmap(buffer.ToArray());
            }
            catch (Exception ex) { MessageBox.Show(ex.Message); }
            finally { select.IsEnabled = true; }
        }
        select.SelectionChanged += async (_, _) => await Render(); await Render(); win.ShowDialog();
    }
    async Task Send(JsonNode order, string selected)
    {
        var id = order["id"]!.ToString(); var docs = order["docs"]!.AsArray();
        foreach (var doc in docs) PrintEngine.Validate(selected, doc!);
        var claim = await api.Call("action", new { id, action = "Printing", printer = selected });
        var job = claim["job"]!.ToString();
        var log = Path.Combine(Api.Home, "jobs.log"); var names = new List<string>(); bool possible = false;
        try
        {
            File.AppendAllText(log, id + " " + job + " claimed\n");
            for (int i = 0; i < docs.Count; i++)
            {
                var d = docs[i]!; var data = await api.Fetch(id, i, d);
                string title = "PrintPe " + order["pickup"] + " " + job[..8] + "-" + (i + 1);
                possible = true; var spool = await Task.Run(() => PrintEngine.Send(selected, title, data, d)); names.Add(spool); File.AppendAllText(log, job + " " + spool + "\n");
            }
            await api.Call("action", new { id, job, action = "Sent to printer", spool = string.Join(", ", names)[..Math.Min(245, string.Join(", ", names).Length)] });
        }
        catch (Exception ex)
        {
            if (!possible) await api.Call("action", new { id, job, action = "Failed" });
            throw new Exception((possible ? "Inspect the printer and reconcile manually. " : "") + ex.Message);
        }
        finally { await RefreshOrders(); }
    }
}
