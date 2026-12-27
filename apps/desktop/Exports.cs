using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Json.Nodes;
using System.Collections.Generic;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace PrintPe;

public partial class Shell
{
    // A4, rendered at twice the display resolution so exported text and QR edges stay crisp.
    internal static void SaveSheet(string path,StackPanel page)
    {
        page.Width=794; page.Height=1123; page.Background=Brushes.White;
        page.Measure(new Size(794,1123)); page.Arrange(new Rect(0,0,794,1123));page.UpdateLayout();
        var bitmap=new RenderTargetBitmap(1588,2246,192,192,PixelFormats.Pbgra32);
        bitmap.Render(page);
        var jpg=new JpegBitmapEncoder{QualityLevel=97};
        jpg.Frames.Add(BitmapFrame.Create(bitmap));
        using var bytes=new MemoryStream();jpg.Save(bytes);
        using var file=File.Create(path);
        void Write(string str)=>file.Write(Encoding.ASCII.GetBytes(str));
        var offsets=new List<long>();
        void Obj(string value){offsets.Add(file.Position);Write($"{offsets.Count} 0 obj\n{value}\nendobj\n");}
        Write("%PDF-1.4\n");
        Obj("<< /Type /Catalog /Pages 2 0 R >>");
        Obj("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
        Obj("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /P 5 0 R >> >> /Contents 4 0 R >>");
        const string draw="q 595 0 0 842 0 0 cm /P Do Q";
        Obj($"<< /Length {draw.Length} >>\nstream\n{draw}\nendstream");
        offsets.Add(file.Position);
        Write($"5 0 obj\n<< /Type /XObject /Subtype /Image /Width 1588 /Height 2246 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length {bytes.Length} >>\nstream\n");
        bytes.WriteTo(file);Write("\nendstream\nendobj\n");
        long start=file.Position;
        Write("xref\n0 6\n0000000000 65535 f \n");
        foreach(long n in offsets)Write($"{n:D10} 00000 n \n");
        Write($"trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n{start}\n%%EOF\n");
    }
    internal static StackPanel Sheet(string heading,IEnumerable<string> lines,BitmapImage? qr=null)
    {
        var page=new StackPanel();
        void Add(string s,int size,string colour){
            var label=Text(s,size,colour,true);
            label.Margin=new Thickness(52,10,52,10);
            label.TextAlignment=TextAlignment.Center;
            page.Children.Add(label);
        }
        page.Children.Add(new Border{Height=12,Background=Brush("#FF660E"),Margin=new Thickness(0,0,0,48)});
        Add("PrintPe",44,"#E15200");Add(heading,32,"#19191B");
        if(qr!=null) page.Children.Add(new Image{Source=qr,Width=550,Height=550});
        foreach(var line in lines)Add(line,20,"#292929");
        return page;
    }
    static void ExportSheet(string name,StackPanel page)
    {
        var dlg=new Microsoft.Win32.SaveFileDialog{FileName=name+".pdf",Filter="PDF|*.pdf",DefaultExt=".pdf"};
        if(dlg.ShowDialog()==true)SaveSheet(dlg.FileName,page);
    }
    static IEnumerable<string> Breakdown(List<JsonNode> rows)
    {
        var done=rows.Where(o=>o["status"]!.ToString()=="Completed").ToList();
        yield return $"{rows.Count} orders   ·   {done.Count} completed   ·   {rows.Count(o=>o["status"]!.ToString()=="Cancelled")} cancelled   ·   {rows.Count(o=>o["status"]!.ToString()=="Failed")} failed";
        yield return "Completed revenue   "+ShopModel.Money(done.Sum(o=>(long)o["total"]!));
        foreach(string ink in new[]{"bw","colour"}){
            int pages=done.SelectMany(o=>o["docs"]!.AsArray()).Where(d=>d!["options"]!["ink"]!.ToString()==ink).Sum(d=>d!["pages"]!.AsArray().Count*(int)d["options"]!["copies"]!);
            yield return (ink=="bw"?"Black & white":"Colour")+"   ·   "+pages+" pages";
        }
        foreach(var group in done.GroupBy(o=>o["payment"]!.ToString()))yield return group.Key+"   ·   "+ShopModel.Money(group.Sum(o=>(long)o["total"]!));
        foreach(var group in done.GroupBy(o=>o["printer"]?.ToString()??"Unknown").OrderByDescending(g=>g.Count()).Take(5))
            yield return group.Key.Substring(0,Math.Min(group.Key.Length,44))+"   ·   "+group.Count()+" completed jobs";
    }
    void QueueView()
    {
        Btn(main,"Refresh queue",()=>{ShowTab("Print queue");return System.Threading.Tasks.Task.CompletedTask;});
        foreach(string device in PrintEngine.Installed()){
            var card=Card(main);card.Children.Add(Text(device,17,"#19191B",true));
            try{
                using var q=PrintEngine.Queue(device);
                if(q==null){card.Children.Add(Text("Queue information unavailable"));continue;}
                q.Refresh();card.Children.Add(Text(q.QueueStatus+"   ·   "+q.NumberOfJobs+" Windows jobs"));
                foreach(var j in q.GetPrintJobInfoCollection().Where(j=>j.Name.StartsWith("PrintPe ")))
                    card.Children.Add(Text(j.Name+"   ·   "+j.JobStatus+"   ·   "+j.NumberOfPagesPrinted+" pages reported"));
            }catch(Exception e){card.Children.Add(Text(e.Message));}
        }
    }
}
