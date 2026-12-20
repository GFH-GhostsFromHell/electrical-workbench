using System.IO.Compression;
using System.Text.Json;
using Autodesk.Revit.DB;
using Autodesk.Revit.DB.Electrical;

namespace ElectricalWorkbench.Revit;

// An unscaled schematic; native Wire objects are graphics without connector/system assignments.
// Never represent these wires as modeled AC90 cable, a fire alarm circuit, or a measured takeoff.
internal static class BxSchematic {
    internal const string OutputName="bx-schematic-native.zip";
    private const string Pdf="bx-schematic.pdf", Model="bx-schematic.rvt", Report="bx-schematic-evidence.json";
    private const double DiagramMultiplier=.1; // Arbitrary display coordinate mapping, not physical dimensions.
    private static XYZ Point(JsonElement p) {
        if(p.GetArrayLength()!=2) throw new ArgumentException("Expected two diagram coordinates.");
        double x=p[0].GetDouble(),y=p[1].GetDouble();
        if(!double.IsFinite(x)||!double.IsFinite(y)||x<0||y<0||x>200||y>200)
            throw new ArgumentException("Invalid diagram coordinate.");
        return new XYZ(UnitUtils.ConvertToInternalUnits(x*DiagramMultiplier,UnitTypeId.Meters),
            UnitUtils.ConvertToInternalUnits(-y*DiagramMultiplier,UnitTypeId.Meters),0);
    }
    private static string Label(JsonElement e) {
        string t=e.GetString()??"";
        if(t.Length is <1 or >64 || t.Any(char.IsControl)) throw new ArgumentException("Invalid diagram label.");
        return t;
    }
    private static XYZ[] Path(JsonElement e) {
        if(e.GetArrayLength() is <2 or >120) throw new ArgumentException("Invalid diagram path.");
        var points=e.EnumerateArray().Select(Point).ToArray();
        for(int i=1;i<points.Length;i++) {
            if(points[i].DistanceTo(points[i-1])<.001) throw new ArgumentException("Coincident diagram points.");
        }
        return points;
    }
    private static void LineIn(Document doc,View v,XYZ a,XYZ b,Color color,int weight) {
        var line=doc.Create.NewDetailCurve(v,Line.CreateBound(a,b));
        v.SetElementOverrides(line.Id,new OverrideGraphicSettings().SetProjectionLineColor(color).SetProjectionLineWeight(weight));
    }
    private static void Marker(Document doc,View v,XYZ p,Color color) {
        const double half=.035;
        var q=new[]{p+new XYZ(-half,-half,0),p+new XYZ(half,-half,0),p+new XYZ(half,half,0),p+new XYZ(-half,half,0)};
        for(int i=0;i<4;i++) LineIn(doc,v,q[i],q[(i+1)%4],color,3);
    }
    private static readonly Color[] Palette={new(0,115,135),new(25,100,200),new(150,60,155),new(225,110,25),
        new(30,140,75),new(170,80,55),new(190,55,125),new(50,135,175)};
    internal static void Generate(Document doc,JsonElement root,string folder) {
        if(root.GetProperty("schemaVersion").GetInt32()!=1 ||
           root.GetProperty("units").GetString()!="normalized-schematic" ||
           !root.GetProperty("notToScale").GetBoolean() || !root.GetProperty("conceptOnly").GetBoolean() ||
           root.GetProperty("alarmConnections").GetArrayLength()!=0)
            throw new ArgumentException("Only unscaled concepts without inferred alarm connections.");
        XYZ panel=Point(root.GetProperty("panel").GetProperty("location"));
        var walls=root.GetProperty("walls");
        var fixtures=root.GetProperty("observedFixtures");
        var alarms=root.GetProperty("alarmSymbols");
        if(walls.GetArrayLength()>100||fixtures.GetArrayLength()>100||alarms.GetArrayLength()>100)
            throw new ArgumentException("Diagram too complex.");
        var viewIds=new List<ElementId>();
        var results=new List<(string Circuit,string Layer,Wire Wire,int Vertices)>();
        int alarmCount=0, alarmReviewPathCount=0, alarmReviewSegmentCount=0;
        using(var tx=new Transaction(doc,"Unscaled native wiring schematic")) {
            tx.Start();
            var level=new FilteredElementCollector(doc).OfClass(typeof(Level)).OfType<Level>()
                .FirstOrDefault(l=>Math.Abs(l.Elevation)<1e-6) ?? Level.Create(doc,0);
            level.Name="EWB schematic level";
            var viewType=new FilteredElementCollector(doc).OfClass(typeof(ViewFamilyType)).Cast<ViewFamilyType>()
                .First(t=>t.ViewFamily==ViewFamily.FloorPlan);
            var wireType=new FilteredElementCollector(doc).OfCategory(BuiltInCategory.OST_Wire)
                .WhereElementIsElementType().OfType<WireType>().FirstOrDefault()
                ?? throw new InvalidOperationException("No native wire type in template.");
            var textType=new FilteredElementCollector(doc).OfClass(typeof(TextNoteType)).FirstElementId();
            if(textType==ElementId.InvalidElementId) throw new InvalidOperationException("No text note type.");
            ViewPlan Plan(string name) {
                var v=ViewPlan.Create(doc,viewType.Id,level.Id);v.Name=name;v.Scale=50;
                v.Discipline=ViewDiscipline.Electrical;
                viewIds.Add(v.Id);
                foreach(var w in walls.EnumerateArray()) {
                    var p=Path(w);
                    for(int i=1;i<p.Length;i++) LineIn(doc,v,p[i-1],p[i],new Color(120,125,135),2);
                }
                if(root.TryGetProperty("roomLabels",out var rooms)) {
                    if(rooms.GetArrayLength()>24) throw new ArgumentException("Too many room labels.");
                    foreach(var room in rooms.EnumerateArray())
                        TextNote.Create(doc,v.Id,Point(room.GetProperty("point")),Label(room.GetProperty("label")),textType);
                }
                Marker(doc,v,panel,new Color(30,35,45));
                TextNote.Create(doc,v.Id,panel+new XYZ(.15,.15,0),"PANEL (schematic)",textType);
                TextNote.Create(doc,v.Id,new XYZ(0,2,0),"CONCEPT ONLY - NOT TO SCALE - NO VERIFIED CIRCUIT OR CABLE LENGTH",textType);
                return v;
            }
            foreach(string layer in new[]{"power","lighting"}) {
                var v=Plan("EWB "+layer+" - proposed wiring");
                var paths=root.GetProperty(layer);
                if(paths.GetArrayLength() is <1 or >24) throw new ArgumentException("Invalid route count.");
                var seen=new HashSet<string>();
                int index=0;
                foreach(var item in paths.EnumerateArray()) {
                    string circuit=Label(item.GetProperty("circuit"));
                    if(!seen.Add(circuit)) throw new ArgumentException("Duplicate circuit.");
                    var p=Path(item.GetProperty("proposedPath"));
                    if(p[0].DistanceTo(panel)>.001) throw new ArgumentException("Path does not start at panel.");
                    var color=Palette[index++%Palette.Length];
                    // Native graphical wire; deliberately unconnected to prevent false circuit claims.
                    var wire=Wire.Create(doc,wireType.Id,v.Id,WiringType.Chamfer,p,null,null);
                    v.SetElementOverrides(wire.Id,new OverrideGraphicSettings().SetProjectionLineColor(color).SetProjectionLineWeight(4));
                    TextNote.Create(doc,v.Id,p[^1]+new XYZ(.1,.1,0),"C "+circuit+" (PROPOSED)",textType);
                    if(layer=="power") {
                        var devices=item.GetProperty("deviceLocations");
                        if(devices.GetArrayLength() is <1 or >40) throw new ArgumentException("Invalid device count.");
                        foreach(var d in devices.EnumerateArray()) {
                            var dp=Point(d);
                            if(!p.Any(q=>q.DistanceTo(dp)<.001)) throw new ArgumentException("Estimated device is not on path.");
                            Marker(doc,v,dp,color);
                        }
                    }
                    results.Add((circuit,layer,wire,p.Length));
                }
                if(layer=="lighting") foreach(var f in fixtures.EnumerateArray()) {
                    var p=Point(f.GetProperty("point"));
                    Marker(doc,v,p,new Color(40,55,75));
                    TextNote.Create(doc,v.Id,p+new XYZ(.1,.1,0),Label(f.GetProperty("label")),textType);
                }
            }
            var alarmView=Plan("EWB fire alarm - pathway review only");
            TextNote.Create(doc,alarmView.Id,new XYZ(0,1,0),"NO FIRE ALARM CONNECTIONS INFERRED - VERIFY RISER AND LEGEND",textType);
            if(root.TryGetProperty("alarmReviewPaths",out var reviewPaths)) {
                if(reviewPaths.GetArrayLength()>12) throw new ArgumentException("Too many alarm review paths.");
                foreach(var item in reviewPaths.EnumerateArray()) {
                    var p=Path(item);
                    for(int i=1;i<p.Length;i++) {
                        LineIn(doc,alarmView,p[i-1],p[i],new Color(195,45,45),3);
                        alarmReviewSegmentCount++;
                    }
                    alarmReviewPathCount++;
                }
                TextNote.Create(doc,alarmView.Id,new XYZ(0,0,0),"RED LINE: POSSIBLE PATHWAY ONLY - NOT A CIRCUIT",textType);
            }
            foreach(var a in alarms.EnumerateArray()) {
                var p=Point(a.GetProperty("point"));Marker(doc,alarmView,p,new Color(195,45,45));
                TextNote.Create(doc,alarmView.Id,p+new XYZ(.1,.1,0),Label(a.GetProperty("label")),textType);
                alarmCount++;
            }
            if(tx.Commit()!=TransactionStatus.Committed) throw new InvalidOperationException("Schematic transaction failed.");
        }
        var wires=results.Select(r=> {
            if(doc.GetElement(r.Wire.Id) is not Wire w || w.NumberOfVertices!=r.Vertices)
                throw new InvalidOperationException("Native wire evidence mismatch.");
            return new {circuit=r.Circuit,layer=r.Layer,elementId=w.Id.Value,vertexCount=w.NumberOfVertices,wireType=doc.GetElement(w.GetTypeId()).Name};
        }).ToArray();
        var report=new {schemaVersion=1,source="Revit committed native Wire elements",conceptOnly=true,notToScale=true,
            connectedElectricalSystems=false,physicalBxModeled=false,fireAlarmConnections=0,alarmSymbols=alarmCount,alarmReviewPathCount,alarmReviewSegmentCount,
            viewCount=viewIds.Count,wireCount=wires.Length,wires};
        if(!doc.Export(folder,viewIds,new PDFExportOptions {Combine=true,FileName=System.IO.Path.GetFileNameWithoutExtension(Pdf)})||
            !File.Exists(System.IO.Path.Combine(folder,Pdf))) throw new InvalidOperationException("BX PDF export failed.");
        doc.SaveAs(System.IO.Path.Combine(folder,Model),new SaveAsOptions {OverwriteExistingFile=false});
        File.WriteAllText(System.IO.Path.Combine(folder,Report),JsonSerializer.Serialize(report,new JsonSerializerOptions{WriteIndented=true}));
    }
    internal static void Package(string folder) {
        using var zip=ZipFile.Open(System.IO.Path.Combine(folder,OutputName),ZipArchiveMode.Create);
        foreach(string file in new[]{Pdf,Model,Report}) zip.CreateEntryFromFile(System.IO.Path.Combine(folder,file),file);
        Console.WriteLine("EWB native BX schematic package created.");
    }
}
