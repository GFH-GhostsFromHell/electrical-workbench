using System.IO.Compression;
using System.Text.Json;
using Autodesk.Revit.DB;
using Autodesk.Revit.DB.Electrical;

namespace ElectricalWorkbench.Revit;

// Builds routes planned in the app ("Save input for Revit") as native conduit and cable tray on their floors.
// Conduit corners must be real connected elbows: a missing fitting is an error, never two loose ends.
// Tray corners are left open and counted, because tray fittings depend on families this project may not have.
// No architecture, clash check, supports, verified EMT family or Code approval.
internal static class PlanRoute {
    internal const string OutputName = "plan-routes-native.zip";
    private const string Model = "plan-routes.rvt", Pdf = "plan-routes.pdf", Report = "plan-routes-report.json";
    private sealed record Run(string Route,int Number,string System,bool Tray,double SizeMm,XYZ[] Points);
    private sealed record Made(Run Input,List<MEPCurve> Parts,List<FamilyInstance> Elbows);
    private static double Ft(double m) => UnitUtils.ConvertToInternalUnits(m,UnitTypeId.Meters);
    private static double M(double ft) => UnitUtils.ConvertFromInternalUnits(ft,UnitTypeId.Meters);
    private static double[] Metres(XYZ p) => new[]{M(p.X),M(p.Y),M(p.Z)};
    private static double Number(JsonElement e,double min,double max) {
        double v=e.GetDouble();
        if(!double.IsFinite(v) || v<min || v>max) throw new ArgumentException("A dimension is out of range.");
        return v;
    }
    private static string Text(JsonElement e,int most) {
        string s=e.GetString() ?? "";
        if(s.Length<1 || s.Length>most || s.Any(char.IsControl)) throw new ArgumentException("A name is not usable.");
        return s;
    }
    private static List<Run> Read(JsonElement plan) {
        var items=plan.GetProperty("runs");
        if(items.GetArrayLength() is <1 or >200) throw new ArgumentException("Expected 1 to 200 runs.");
        var runs=new List<Run>(); int parts=0;
        foreach(var r in items.EnumerateArray()) {
            string kind=r.GetProperty("kind").GetString() ?? "";
            if(kind is not ("conduit" or "tray")) throw new ArgumentException("Unknown kind of run.");
            bool tray=kind=="tray";
            double size=Number(r.GetProperty(tray?"widthMm":"nominalMm"),tray?50:10,tray?1000:160);
            var list=r.GetProperty("points");
            if(list.GetArrayLength() is <2 or >130) throw new ArgumentException("Invalid path.");
            var pts=list.EnumerateArray().Select(p=>{
                if(p.GetArrayLength()!=3) throw new ArgumentException("Expected metres X, Y, Z.");
                // The drawing counts down the page, and Revit counts up, so Y is turned over.
                return new XYZ(Ft(Number(p[0],-2000,2000)),-Ft(Number(p[1],-2000,2000)),Ft(Number(p[2],-300,1000)));
            }).ToArray();
            for(int i=1;i<pts.Length;i++) {
                var d=pts[i]-pts[i-1];
                int along=new[]{d.X,d.Y,d.Z}.Count(v=>Math.Abs(v)>1e-6);
                if(d.GetLength()<Ft(.02) || along!=1) throw new ArgumentException("Every part must run along one direction.");
                if(i>1 && Math.Abs(d.Normalize().DotProduct((pts[i-1]-pts[i-2]).Normalize()))>1e-6)
                    throw new ArgumentException("Every corner must be square.");
            }
            parts+=pts.Length-1;
            if(parts>1500) throw new ArgumentException("Too many parts.");
            runs.Add(new Run(Text(r.GetProperty("route"),60),r.GetProperty("number").GetInt32(),
                Text(r.GetProperty("system"),20),tray,size,pts));
        }
        return runs;
    }
    private static Connector[] Ends(ConnectorManager m) => m.Connectors.Cast<Connector>()
        .Where(c=>c.ConnectorType==ConnectorType.End).ToArray();
    private static Connector Open(MEPCurve c,XYZ at) {
        var found=Ends(c.ConnectorManager).Where(e=>!e.IsConnected && e.Origin.DistanceTo(at)<Ft(.002)).ToArray();
        return found.Length==1 ? found[0] : throw new InvalidOperationException("Expected one open end at a corner.");
    }
    private static void Set(Element e,BuiltInParameter which,double mm) {
        var p=e.get_Parameter(which);
        if(p==null || p.StorageType!=StorageType.Double) throw new InvalidOperationException("This part has no size.");
        if(Math.Abs(M(p.AsDouble())*1000-mm)>.1 && (p.IsReadOnly || !p.Set(Ft(mm/1000))))
            throw new InvalidOperationException("This size is not in the project.");
    }
    private static BuiltInParameter SizeOf(bool tray) =>
        tray ? BuiltInParameter.RBS_CABLETRAY_WIDTH_PARAM : BuiltInParameter.RBS_CONDUIT_DIAMETER_PARAM;
    private static ViewFamilyType FamilyOf(Document doc,ViewFamily family) =>
        new FilteredElementCollector(doc).OfClass(typeof(ViewFamilyType)).Cast<ViewFamilyType>().First(t=>t.ViewFamily==family);

    internal static void Generate(Document doc,JsonElement plan,string folder) {
        if(plan.GetProperty("schemaVersion").GetInt32()!=1) throw new ArgumentException("Unsupported plan version.");
        var runs=Read(plan);
        var floors=plan.GetProperty("levels").EnumerateArray()
            .Select(l=>(Name:Text(l.GetProperty("name"),60),Z:Number(l.GetProperty("elevationM"),-300,1000))).OrderBy(l=>l.Z).ToArray();
        if(floors.Length is <1 or >60) throw new ArgumentException("Expected 1 to 60 floors.");
        for(int i=1;i<floors.Length;i++) if(floors[i].Z-floors[i-1].Z<1) throw new ArgumentException("Floors must be at least a metre apart.");
        var levels=new List<Level>(); var views=new List<ElementId>(); var made=new List<Made>();
        using(var tx=new Transaction(doc,"Electrical Workbench plan routes")) {
            tx.Start();
            var had=new FilteredElementCollector(doc).OfClass(typeof(Level)).Cast<Level>().ToList();
            for(int i=0;i<floors.Length;i++) {
                double z=Ft(floors[i].Z);
                var level=had.FirstOrDefault(l=>Math.Abs(l.Elevation-z)<1e-6 && !levels.Contains(l)) ?? Level.Create(doc,z);
                level.Name=$"EWB {i+1}"; // names from a drawing can hold characters Revit refuses; the report keeps both
                levels.Add(level);
            }
            Level LevelOf(XYZ a,XYZ b) { double low=Math.Min(a.Z,b.Z)+1e-6; return levels.LastOrDefault(l=>l.Elevation<=low) ?? levels[0]; }
            var conduitType=new FilteredElementCollector(doc).OfClass(typeof(ConduitType)).Cast<ConduitType>()
                .OrderBy(t=>t.Id.Value).FirstOrDefault(t=>t.IsWithFitting && t.Elbow!=null);
            var trayType=new FilteredElementCollector(doc).OfClass(typeof(CableTrayType)).Cast<CableTrayType>()
                .OrderBy(t=>t.Id.Value).FirstOrDefault();
            if(runs.Any(r=>!r.Tray && r.Points.Length>2) && conduitType==null)
                throw new InvalidOperationException("The project has no conduit type with elbows.");
            if(runs.Any(r=>r.Tray) && trayType==null) throw new InvalidOperationException("The project has no cable tray type.");
            foreach(var run in runs) {
                var parts=new List<MEPCurve>(); var elbows=new List<FamilyInstance>();
                for(int i=1;i<run.Points.Length;i++) {
                    XYZ a=run.Points[i-1],b=run.Points[i]; var level=LevelOf(a,b).Id;
                    MEPCurve part=run.Tray ? CableTray.Create(doc,trayType!.Id,a,b,level)
                        : Conduit.Create(doc,conduitType?.Id ?? ElementId.InvalidElementId,a,b,level);
                    Set(part,SizeOf(run.Tray),run.SizeMm);
                    parts.Add(part);
                }
                doc.Regenerate();
                if(!run.Tray) for(int i=1;i<parts.Count;i++) {
                    elbows.Add(doc.Create.NewElbowFitting(Open(parts[i-1],run.Points[i]),Open(parts[i],run.Points[i]))
                        ?? throw new InvalidOperationException("Revit did not make an elbow."));
                    doc.Regenerate();
                }
                made.Add(new Made(run,parts,elbows));
            }
            // A plan view normally stops below the ceiling. Raise its cut so the conduit on that floor shows.
            for(int i=0;i<levels.Count;i++) {
                double top=i+1<levels.Count ? levels[i+1].Elevation : double.MaxValue,floor=levels[i].Elevation;
                double high=runs.SelectMany(r=>r.Points).Where(p=>p.Z>=floor-1e-6 && p.Z<top-1e-6).Select(p=>p.Z-floor).DefaultIfEmpty(Ft(1.2)).Max()+Ft(.15);
                var view=ViewPlan.Create(doc,FamilyOf(doc,ViewFamily.FloorPlan).Id,levels[i].Id);
                view.Name="EWB routes - "+levels[i].Name; view.Scale=100; view.DetailLevel=ViewDetailLevel.Fine;
                var range=view.GetViewRange();
                foreach(var plane in new[]{PlanViewPlane.TopClipPlane,PlanViewPlane.CutPlane,PlanViewPlane.BottomClipPlane,PlanViewPlane.ViewDepthPlane}) {
                    if(plane!=PlanViewPlane.CutPlane) range.SetLevelId(plane,levels[i].Id);
                    range.SetOffset(plane,plane==PlanViewPlane.TopClipPlane ? high+Ft(.05) : plane==PlanViewPlane.CutPlane ? high : 0);
                }
                view.SetViewRange(range); views.Add(view.Id);
            }
            var iso=View3D.CreateIsometric(doc,FamilyOf(doc,ViewFamily.ThreeDimensional).Id);
            iso.Name="EWB routes - all floors"; iso.DetailLevel=ViewDetailLevel.Fine; views.Insert(0,iso.Id);
            if(tx.Commit()!=TransactionStatus.Committed) throw new InvalidOperationException("Revit did not accept the routes.");
        }
        // Everything reported is read back from what Revit kept, not copied from the input.
        var rows=made.Select(m=>{
            foreach(var e in m.Elbows) {
                var ends=Ends(e.MEPModel?.ConnectorManager ?? throw new InvalidOperationException("An elbow has no connectors."));
                if(ends.Length!=2 || ends.Any(c=>!c.IsConnected)) throw new InvalidOperationException("An elbow is not joined at both ends.");
            }
            int open=m.Parts.Sum(p=>Ends(p.ConnectorManager).Count(c=>!c.IsConnected));
            if(!m.Input.Tray && open!=2) throw new InvalidOperationException("A conduit does not have two open ends.");
            var parts=m.Parts.Select(p=>{
                double size=M(p.get_Parameter(SizeOf(m.Input.Tray)).AsDouble())*1000;
                if(Math.Abs(size-m.Input.SizeMm)>.1) throw new InvalidOperationException("Revit changed a size.");
                var line=(p.Location as LocationCurve)?.Curve ?? throw new InvalidOperationException("A part has no line.");
                return new {elementId=p.Id.Value,typeName=doc.GetElement(p.GetTypeId()).Name,sizeMm=size,
                    startM=Metres(line.GetEndPoint(0)),endM=Metres(line.GetEndPoint(1)),lengthM=M(line.Length)};
            }).ToArray();
            return new {route=m.Input.Route,number=m.Input.Number,system=m.Input.System,kind=m.Input.Tray?"tray":"conduit",parts,
                elbows=m.Elbows.Select(e=>new {elementId=e.Id.Value,typeName=e.Symbol.FamilyName}).ToArray(),
                openCorners=m.Input.Tray?m.Parts.Count-1:0,openEnds=open,straightLengthM=parts.Sum(p=>p.lengthM)};
        }).ToArray();
        var report=new {schemaVersion=1,source="Revit committed native elements",conceptOnly=true,units="m",
            notice="Planning model. Project conduit and tray types, not verified products. Straight lengths leave out elbows. No supports, clash check, architecture or Code approval.",
            levels=levels.Select((l,i)=>new {elementId=l.Id.Value,name=l.Name,plan=floors[i].Name,elevationM=M(l.Elevation)}).ToArray(),
            viewCount=views.Count,runs=rows};
        var pdf=new PDFExportOptions {Combine=true,FileName=Path.GetFileNameWithoutExtension(Pdf)};
        if(!doc.Export(folder,views,pdf) || !File.Exists(Path.Combine(folder,Pdf))) throw new InvalidOperationException("PDF export failed.");
        doc.SaveAs(Path.Combine(folder,Model),new SaveAsOptions {OverwriteExistingFile=false});
        File.WriteAllText(Path.Combine(folder,Report),JsonSerializer.Serialize(report,new JsonSerializerOptions{WriteIndented=true}));
    }
    internal static void Package(string folder) {
        using var zip=ZipFile.Open(Path.Combine(folder,OutputName),ZipArchiveMode.Create);
        foreach(var file in new[]{Model,Pdf,Report}) zip.CreateEntryFromFile(Path.Combine(folder,file),file);
        Console.WriteLine("EWB plan route package created.");
    }
}
