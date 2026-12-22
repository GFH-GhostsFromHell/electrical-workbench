using System.IO.Compression;
using System.Text.Json;
using Autodesk.Revit.DB;
using Autodesk.Revit.DB.Electrical;

namespace ElectricalWorkbench.Revit;

// Unscaled drafting views, not modeled AC90 cable, connected circuits or a measured takeoff.
// The native Wire is retained in the RVT, hidden in the presentation view: Revit's chamfered
// graphics can visually miss devices at bends. Presentation segments preserve the supplied path.
internal static class BxSchematic {
    internal const string OutputName="bx-schematic-native.zip";
    private const string Pdf="bx-schematic.pdf", Model="bx-schematic.rvt", Report="bx-schematic-evidence.json";
    private const double DiagramMultiplier=.1;
    private const double DeviceRadius=.30, PanelRadius=.47;
    private static readonly Color Ink=new(28,43,59), WallInk=new(105,117,130), ReviewInk=new(169,37,48);
    private static readonly Color[] Palette={new(24,91,155),new(117,58,157),new(174,50,102),new(0,110,116),
        new(0,126,73),new(160,85,8),new(178,92,25),new(47,130,166)};
    private static XYZ At(double x,double y)=>new(x,y,0);
    private static XYZ Point(JsonElement p) {
        if(p.GetArrayLength()!=2) throw new ArgumentException("Expected two diagram coordinates.");
        double x=p[0].GetDouble(),y=p[1].GetDouble();
        if(!double.IsFinite(x)||!double.IsFinite(y)||x<0||y<0||x>200||y>200)
            throw new ArgumentException("Invalid diagram coordinate.");
        return At(UnitUtils.ConvertToInternalUnits(x*DiagramMultiplier,UnitTypeId.Meters),
            UnitUtils.ConvertToInternalUnits(-y*DiagramMultiplier,UnitTypeId.Meters));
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
        if(a.DistanceTo(b)<=doc.Application.ShortCurveTolerance) throw new ArgumentException("Draft segment shorter than Revit tolerance; review source path.");
        var line=doc.Create.NewDetailCurve(v,Line.CreateBound(a,b));
        v.SetElementOverrides(line.Id,new OverrideGraphicSettings().SetProjectionLineColor(color).SetProjectionLineWeight(weight));
    }
    private static void Polygon(Document doc,View v,XYZ p,XYZ[] offsets,Color color,int weight=3) {
        for(int i=0;i<offsets.Length;i++) LineIn(doc,v,p+offsets[i],p+offsets[(i+1)%offsets.Length],color,weight);
    }
    private static void Circle(Document doc,View v,XYZ p,double r,Color color) {
        var q=Enumerable.Range(0,20).Select(i=>At(r*Math.Cos(i*Math.PI/10),r*Math.Sin(i*Math.PI/10))).ToArray();
        Polygon(doc,v,p,q,color,2);
    }
    // Generic power point, not an asserted duplex/appliance device type.
    private static void PowerSymbol(Document doc,View v,XYZ p,Color color) {
        Circle(doc,v,p,DeviceRadius,color);
        foreach(double x in new[]{-.09,.09}) LineIn(doc,v,p+At(x,-.16),p+At(x,.16),color,2);
    }
    private static void LightSymbol(Document doc,View v,XYZ p,Color color) {
        Circle(doc,v,p,DeviceRadius,color);
        LineIn(doc,v,p+At(-.15,-.15),p+At(.15,.15),color,2);
        LineIn(doc,v,p+At(-.15,.15),p+At(.15,-.15),color,2);
    }
    private static void AlarmSymbol(Document doc,View v,XYZ p,string label) {
        // SA/CO-SA are shown as generic diamonds; other source tags remain unclassified squares.
        double r=DeviceRadius;
        var q=label is "SA" or "CO/SA"
            ?new[]{At(0,r),At(r,0),At(0,-r),At(-r,0)}
            :new[]{At(-r,-r),At(r,-r),At(r,r),At(-r,r)};
        Polygon(doc,v,p,q,ReviewInk,2);
    }
    private static void PanelSymbol(Document doc,View v,XYZ p) {
        Polygon(doc,v,p,new[]{At(-.24,-.47),At(.24,-.47),At(.24,.47),At(-.24,.47)},Ink,3);
        LineIn(doc,v,p+At(-.14,-.25),p+At(.14,-.25),Ink,2);
        LineIn(doc,v,p+At(-.14,0),p+At(.14,0),Ink,2);
        LineIn(doc,v,p+At(-.14,.25),p+At(.14,.25),Ink,2);
    }
    private static ElementId NoteType(Document doc,TextNoteType source,string name,double mm) {
        var type=(TextNoteType)source.Duplicate(name);
        var size=type.get_Parameter(BuiltInParameter.TEXT_SIZE);
        double target=UnitUtils.ConvertToInternalUnits(mm,UnitTypeId.Millimeters);
        if(size==null||size.IsReadOnly||(Math.Abs(size.AsDouble()-target)>1e-9&&!size.Set(target)))
            throw new InvalidOperationException("Unable to set drafting text size.");
        return type.Id;
    }
    private sealed record Box(double L,double B,double R,double T) {
        public bool Intersects(Box b)=>L<b.R&&R>b.L&&B<b.T&&T>b.B;
        public static Box Around(XYZ p,double r)=>new(p.X-r,p.Y-r,p.X+r,p.Y+r);
        public static Box Segment(XYZ a,XYZ b,double pad=.09)=>new(Math.Min(a.X,b.X)-pad,Math.Min(a.Y,b.Y)-pad,
            Math.Max(a.X,b.X)+pad,Math.Max(a.Y,b.Y)+pad);
    }
    private sealed class Draft {
        public readonly Document Doc;
        public readonly ViewPlan View;
        public readonly ElementId Text,Small,Title;
        public readonly Box Bounds;
        public readonly List<Box> Reserved=new();
        public readonly List<string> Unplaced=new();
        private int legendRow;
        public Draft(Document doc,ViewPlan view,ElementId text,ElementId small,ElementId title,Box bounds) {
            Doc=doc;View=view;Text=text;Small=small;Title=title;Bounds=bounds;
        }
        public void Line(XYZ a,XYZ b,Color color,int weight=3,bool reserve=true) {
            LineIn(Doc,View,a,b,color,weight);
            if(reserve) Reserved.Add(Box.Segment(a,b));
        }
        public void Reserve(XYZ p,double r)=>Reserved.Add(Box.Around(p,r+.06));
        public void TextAt(XYZ p,string value,ElementId type)=>TextNote.Create(Doc,View.Id,p,value,type);
        // Conservative text envelopes, and deterministic nearby candidates. Never knowingly put
        // a large opaque text note across a cable or an outlet. Unplaced source labels are reported.
        public void Place(XYZ p,string value,bool room=false) {
            double width=.18*value.Length+.28,height=.52,gap=room ? .44 : .42;
            var offsets=new[]{At(gap,.62),At(gap,-gap),At(-width-gap,.62),At(-width-gap,-gap),
                At(-width*.5,1.12),At(-width*.5,-1.05),At(gap+1,.62),At(-width-gap-1,.62),
                At(gap+1,-gap),At(-width-gap-1,-gap),At(-width*.5,1.8),At(-width*.5,-1.65)};
            if(room) offsets=new[]{At(0,0)}.Concat(offsets).ToArray();
            foreach(var o in offsets) {
                var q=p+o;
                var candidate=new Box(q.X-.08,q.Y-height-.08,q.X+width+.08,q.Y+.08);
                if(candidate.L<Bounds.L-.1||candidate.R>Bounds.R+.1||candidate.B<Bounds.B-.1||candidate.T>Bounds.T+.1)
                    continue;
                if(Reserved.Any(b=>b.Intersects(candidate))) continue;
                TextAt(q,value,room?Text:Small);Reserved.Add(candidate);return;
            }
            Unplaced.Add(value);
        }
        public void Header(string title,string subtitle) {
            TextAt(At(Bounds.L,Bounds.T+2.8),title,Title);
            TextAt(At(Bounds.L,Bounds.T+1.85),"CONCEPT ONLY | NOT TO SCALE | NO VERIFIED CIRCUIT OR CABLE LENGTH",Small);
            TextAt(At(Bounds.L,Bounds.T+1.1),subtitle,Small);
            TextAt(At(Bounds.R+1.4,Bounds.T),"DRAWING KEY",Text);
            legendRow=1;
        }
        public void Key(string text,Color? color=null) {
            double x=Bounds.R+1.4,y=Bounds.T-.62*legendRow++;
            if(color!=null) {
                Line(At(x,y-.2),At(x+.8,y-.2),color,4,false);
                x+=1.02;
            }
            TextAt(At(x,y),text,Small);
        }
        public void KeysFinish() {
            if(Unplaced.Count>0) {
                Key("Some source tags need manual placement:");
                foreach(var group in Unplaced.GroupBy(label=>label)) Key(group.Key+" ("+group.Count()+")");
            }
        }
    }
    private sealed record Route(string Circuit,XYZ[] Points,XYZ[] Devices,Color Color,int WallIntersections);
    private static double Cross(XYZ a,XYZ b,XYZ c)=>(b.X-a.X)*(c.Y-a.Y)-(b.Y-a.Y)*(c.X-a.X);
    private static bool ProperIntersection(XYZ a,XYZ b,XYZ c,XYZ d) {
        // Only strict crossings in the normalized drawing. Parallel/touching/collinear lines
        // are not counted; this is not a count of physical penetrations or verified conflicts.
        const double e=1e-8;
        double p=Cross(a,b,c),q=Cross(a,b,d),r=Cross(c,d,a),s=Cross(c,d,b);
        return ((p>e&&q< -e)||(p< -e&&q>e))&&((r>e&&s< -e)||(r< -e&&s>e));
    }
    // Optional source drawing, supplied in the same private JSON input. Extents are normalized
    // diagram coordinates in image pixel space, not surveyed dimensions. Never infer registration.
    private sealed record ReferenceImage(Box Bounds,byte[] Bytes,string Extension);
    private static ReferenceImage? ReadReference(JsonElement root) {
        if(!root.TryGetProperty("architectureReference",out var e)) return null;
        if(!e.GetProperty("registrationReviewed").GetBoolean())
            throw new ArgumentException("Review drawing registration before requesting an underlay.");
        var tl=Point(e.GetProperty("topLeft"));var br=Point(e.GetProperty("bottomRight"));
        if(br.X<=tl.X || br.Y>=tl.Y) throw new ArgumentException("Invalid image extents.");
        string media=e.GetProperty("mediaType").GetString()??"";
        string encoded=e.GetProperty("dataBase64").GetString()??"";
        if(encoded.Length is <16 or >2800000) throw new ArgumentException("Invalid underlay size.");
        byte[] bytes=Convert.FromBase64String(encoded);
        bool png=media=="image/png" && bytes.AsSpan().StartsWith(new byte[]{137,80,78,71,13,10,26,10});
        bool jpg=media=="image/jpeg" && bytes.AsSpan().StartsWith(new byte[]{255,216,255});
        if(!png&&!jpg) throw new ArgumentException("Only PNG or JPEG drawing underlays.");
        return new ReferenceImage(new Box(tl.X,br.Y,br.X,tl.Y),bytes,png?".png":".jpg");
    }
    private static bool Inside(Box b,XYZ p)=>p.X>=b.L-1e-6&&p.X<=b.R+1e-6&&p.Y>=b.B-1e-6&&p.Y<=b.T+1e-6;
    private static int Crossings(XYZ[] p,XYZ[][] walls) {
        int count=0;
        for(int i=1;i<p.Length;i++) foreach(var w in walls)
            for(int j=1;j<w.Length;j++) if(ProperIntersection(p[i-1],p[i],w[j-1],w[j])) count++;
        return count;
    }
    private static bool Same(XYZ p,XYZ q)=>p.DistanceTo(q)<.001;
    private static void DrawRoute(Draft d,Route route,XYZ panel,XYZ[] fixtureMarkers) {
        // Only trim at known graphical markers. Other turns remain exact right-angle vertices,
        // including explicit offsets. No auto-snapping to walls, invented offsets or inferred circuits.
        double radius(XYZ p,XYZ direction)=>Same(p,panel)
            ?Math.Min(Math.Abs(direction.X)<1e-9?double.PositiveInfinity:.24/Math.Abs(direction.X),
                      Math.Abs(direction.Y)<1e-9?double.PositiveInfinity:.47/Math.Abs(direction.Y))
            :(route.Devices.Any(q=>Same(p,q))||fixtureMarkers.Any(q=>Same(p,q)))?DeviceRadius:0;
        for(int i=1;i<route.Points.Length;i++) {
            var a=route.Points[i-1];var b=route.Points[i];double length=a.DistanceTo(b);
            var direction=(b-a).Normalize();
            var start=a+direction*Math.Min(radius(a,direction),length*.32);
            var end=b-direction*Math.Min(radius(b,direction),length*.32);
            d.Line(start,end,route.Color,4);
        }
    }
    internal static void Generate(Document doc,JsonElement root,string folder) {
        if(root.GetProperty("schemaVersion").GetInt32()!=1 ||
           root.GetProperty("units").GetString()!="normalized-schematic" ||
           !root.GetProperty("notToScale").GetBoolean() || !root.GetProperty("conceptOnly").GetBoolean() ||
           root.GetProperty("alarmConnections").GetArrayLength()!=0)
            throw new ArgumentException("Only unscaled concepts without inferred alarm connections.");
        XYZ panel=Point(root.GetProperty("panel").GetProperty("location"));
        var walls=root.GetProperty("walls");var fixtures=root.GetProperty("observedFixtures");var alarms=root.GetProperty("alarmSymbols");
        if(walls.GetArrayLength() is <1 or >100 ||fixtures.GetArrayLength()>100||alarms.GetArrayLength()>100)
            throw new ArgumentException("Diagram too complex.");
        var wallPaths=walls.EnumerateArray().Select(Path).ToArray();
        var fixturePoints=fixtures.EnumerateArray().Select(f=>Point(f.GetProperty("point"))).ToArray();
        var roomLabels=root.TryGetProperty("roomLabels",out var rooms)
            ?rooms.EnumerateArray().Select(r=>(Point(r.GetProperty("point")),Label(r.GetProperty("label")))).ToArray()
            :Array.Empty<(XYZ,string)>();
        if(roomLabels.Length>24) throw new ArgumentException("Too many room labels.");
        var extents=wallPaths.SelectMany(w=>w).Append(panel).ToArray();
        var reference=ReadReference(root);
        var bounds=reference?.Bounds??new Box(extents.Min(p=>p.X),extents.Min(p=>p.Y),extents.Max(p=>p.X),extents.Max(p=>p.Y));
        if(reference!=null) {
            var allPoints=extents.Concat(fixturePoints).Concat(alarms.EnumerateArray().Select(a=>Point(a.GetProperty("point"))))
                .Concat(roomLabels.Select(r=>r.Item1));
            if(allPoints.Any(p=>!Inside(bounds,p))) throw new ArgumentException("Drawing markers fall outside registered source.");
        }
        var referenceIds=new List<ElementId>();
        var viewIds=new List<ElementId>();
        var results=new List<(string Circuit,string Layer,Wire Wire,int Vertices,int WallIntersections)>();
        int alarmCount=0,alarmReviewPathCount=0,alarmReviewSegmentCount=0,powerMarkers=0,lightingMarkers=0,unplacedLabels=0;
        using(var tx=new Transaction(doc,"Unscaled native wiring schematic and presentation")) {
            tx.Start();
            var level=new FilteredElementCollector(doc).OfClass(typeof(Level)).OfType<Level>()
                .FirstOrDefault(l=>Math.Abs(l.Elevation)<1e-6) ?? Level.Create(doc,0);
            level.Name="EWB schematic level";
            var viewType=new FilteredElementCollector(doc).OfClass(typeof(ViewFamilyType)).Cast<ViewFamilyType>()
                .First(t=>t.ViewFamily==ViewFamily.FloorPlan);
            var wireType=new FilteredElementCollector(doc).OfCategory(BuiltInCategory.OST_Wire)
                .WhereElementIsElementType().OfType<WireType>().FirstOrDefault()
                ?? throw new InvalidOperationException("No native wire type in template.");
            var sourceText=new FilteredElementCollector(doc).OfClass(typeof(TextNoteType)).Cast<TextNoteType>().First();
            var text=NoteType(doc,sourceText,"EWB room and key",2.1);
            var small=NoteType(doc,sourceText,"EWB device tag",1.7);
            var title=NoteType(doc,sourceText,"EWB drawing title",3.1);
            ImageType? imageType=null;
            if(reference!=null) {
                string imagePath=System.IO.Path.Combine(folder,"ewb-source-plan"+reference.Extension);
                File.WriteAllBytes(imagePath,reference.Bytes);
                using var options=new ImageTypeOptions(imagePath,false,ImageTypeSource.Import);
                imageType=ImageType.Create(doc,options);
            }
            Draft Plan(string name,string sheet,string subtitle) {
                var v=ViewPlan.Create(doc,viewType.Id,level.Id);v.Name=name;v.Scale=50;
                v.Discipline=ViewDiscipline.Electrical;viewIds.Add(v.Id);
                var draft=new Draft(doc,v,text,small,title,bounds);
                if(imageType!=null) {
                    using var placement=new ImagePlacementOptions(At((bounds.L+bounds.R)/2,(bounds.B+bounds.T)/2),BoxPlacement.Center);
                    var img=ImageInstance.Create(doc,v,imageType.Id,placement);
                    img.LockProportions=true;
                    img.Width=bounds.R-bounds.L;
                    if(Math.Abs(img.Height-(bounds.T-bounds.B))>Math.Max(.01,img.Height*.01))
                        throw new ArgumentException("Registered image extents distort aspect ratio; review registration.");
                    img.SetLocation(At((bounds.L+bounds.R)/2,(bounds.B+bounds.T)/2),BoxPlacement.Center);
                    img.DrawLayer=DrawLayer.Background;
                    img.Pinned=true;
                    referenceIds.Add(img.Id);
                    // Traces stay available for crossing checks, but never overwrite the source drawing.
                    foreach(var p in wallPaths) for(int i=1;i<p.Length;i++) draft.Reserved.Add(Box.Segment(p[i-1],p[i]));
                } else foreach(var p in wallPaths) for(int i=1;i<p.Length;i++) draft.Line(p[i-1],p[i],WallInk,2);
                draft.Reserve(panel,PanelRadius);
                draft.Header(sheet,subtitle);
                if(reference!=null) draft.Key("Source drawing / existing markings retained");
                return draft;
            }
            void RoomsAndPanel(Draft draft) {
                PanelSymbol(doc,draft.View,panel);
                draft.Place(panel,"PANEL");
                foreach(var r in roomLabels) draft.Place(r.Item1,r.Item2,true);
                draft.KeysFinish();unplacedLabels+=draft.Unplaced.Count;
            }
            foreach(string layer in new[]{"power","lighting"}) {
                var draft=Plan("EWB "+layer+" - proposed wiring",
                    layer=="power"?"E-01 / PROPOSED POWER ROUTES":"E-02 / PROPOSED LIGHTING ROUTES",
                    reference==null?"TRACED WALL LINES ONLY | VERIFY AGAINST THE ORIGINAL FLOOR PLAN":
                    "REGISTERED SOURCE PHOTO | PROPOSED OVERLAYS | EXISTING MARKINGS RETAINED");
                var v=draft.View;
                var paths=root.GetProperty(layer);
                if(paths.GetArrayLength() is <1 or >24) throw new ArgumentException("Invalid route count.");
                var seen=new HashSet<string>();
                var routes=new List<Route>();var wireIds=new List<ElementId>();
                int index=0;
                foreach(var item in paths.EnumerateArray()) {
                    string circuit=Label(item.GetProperty("circuit"));
                    if(!seen.Add(circuit)) throw new ArgumentException("Duplicate circuit.");
                    var p=Path(item.GetProperty("proposedPath"));
                    if(reference!=null&&p.Any(q=>!Inside(bounds,q))) throw new ArgumentException("Route outside registered source.");
                    if(!Same(p[0],panel)) throw new ArgumentException("Path does not start at panel.");
                    var color=Palette[index++%Palette.Length];
                    XYZ[] devices=Array.Empty<XYZ>();
                    if(layer=="power") {
                        var input=item.GetProperty("deviceLocations");
                        if(input.GetArrayLength() is <1 or >40) throw new ArgumentException("Invalid device count.");
                        devices=input.EnumerateArray().Select(Point).ToArray();
                        if(devices.Any(dp=>!p.Any(q=>Same(dp,q)))) throw new ArgumentException("Estimated device is not on path.");
                    }
                    var route=new Route(circuit,p,devices,color,Crossings(p,wallPaths));
                    routes.Add(route);
                    var wire=Wire.Create(doc,wireType.Id,v.Id,WiringType.Chamfer,p,null,null);
                    wireIds.Add(wire.Id);
                    results.Add((circuit,layer,wire,p.Length,route.WallIntersections));
                }
                // Keep native wire data, but hide Revit's misleading rendered chamfers in these views.
                doc.Regenerate();
                if(wireIds.Any(id=>!doc.GetElement(id).CanBeHidden(v))) throw new InvalidOperationException("Native wire cannot be hidden for drafting.");
                v.HideElements(wireIds);
                foreach(var route in routes) {
                    DrawRoute(draft,route,panel,layer=="lighting"?fixturePoints:Array.Empty<XYZ>());
                    foreach(var point in route.Devices) draft.Reserve(point,DeviceRadius);
                }
                if(layer=="lighting") foreach(var point in fixturePoints) draft.Reserve(point,DeviceRadius);
                foreach(var route in routes) {
                    foreach(var point in route.Devices) { PowerSymbol(doc,v,point,route.Color);powerMarkers++; }
                    // Compact circuit tags; complete circuit legend remains outside the plan.
                    draft.Place(route.Points[^1],"C"+route.Circuit);
                    draft.Key("C"+route.Circuit+"  |  "+(layer=="power"?route.Devices.Length+" est. points":"proposed path"),route.Color);
                    if(route.WallIntersections>0) draft.Key("   Review "+route.WallIntersections+" trace crossing(s)");
                }
                if(layer=="lighting") foreach(var f in fixtures.EnumerateArray()) {
                    var p=Point(f.GetProperty("point"));LightSymbol(doc,v,p,Ink);lightingMarkers++;
                    draft.Place(p,Label(f.GetProperty("label")));
                }
                draft.Key(layer=="power"?"Circle/ticks = est. power point":"Circle/X = observed fixture tag");
                draft.Key("Panel = rectangular symbol");
                draft.Key("Colored lines = proposed route");
                draft.Key("Verify wall/ceiling passages.");
                RoomsAndPanel(draft);
            }
            var alarmDraft=Plan("EWB fire alarm - device review only","E-03 / FIRE ALARM DEVICE REVIEW",
                "NO ALARM CONNECTIONS INFERRED | VERIFY RISER, LEGEND AND DEVICE TYPES");
            var alarmView=alarmDraft.View;
            if(root.TryGetProperty("alarmReviewPaths",out var reviewPaths)) {
                if(reviewPaths.GetArrayLength()>12) throw new ArgumentException("Too many alarm review paths.");
                foreach(var item in reviewPaths.EnumerateArray()) {
                    var p=Path(item);
                    if(reference!=null&&p.Any(q=>!Inside(bounds,q))) throw new ArgumentException("Review path outside registered source.");
                    for(int i=1;i<p.Length;i++) { alarmDraft.Line(p[i-1],p[i],ReviewInk,2);alarmReviewSegmentCount++; }
                    alarmReviewPathCount++;
                }
                if(alarmReviewPathCount>0) alarmDraft.Key("Possible pathway only - NOT a circuit",ReviewInk);
            }
            foreach(var a in alarms.EnumerateArray()) alarmDraft.Reserve(Point(a.GetProperty("point")),DeviceRadius);
            foreach(var a in alarms.EnumerateArray()) {
                var p=Point(a.GetProperty("point"));string label=Label(a.GetProperty("label"));
                AlarmSymbol(doc,alarmView,p,label);alarmDraft.Place(p,label);alarmCount++;
            }
            alarmDraft.Key("Diamond = SA / CO/SA source tag");
            alarmDraft.Key("Square = other source tag");
            alarmDraft.Key("No connections inferred.");
            RoomsAndPanel(alarmDraft);
            if(tx.Commit()!=TransactionStatus.Committed) throw new InvalidOperationException("Schematic transaction failed.");
        }
        var wires=results.Select(r=> {
            if(doc.GetElement(r.Wire.Id) is not Wire w || w.NumberOfVertices!=r.Vertices ||
               doc.GetElement(w.OwnerViewId) is not View owner || !w.IsHidden(owner))
                throw new InvalidOperationException("Native wire evidence mismatch.");
            return new {circuit=r.Circuit,layer=r.Layer,elementId=w.Id.Value,vertexCount=w.NumberOfVertices,
                wireType=doc.GetElement(w.GetTypeId()).Name,wallTraceIntersections=r.WallIntersections};
        }).ToArray();
        if(reference!=null&&(referenceIds.Count!=viewIds.Count||
            referenceIds.Any(id=>doc.GetElement(id) is not ImageInstance img || img.DrawLayer!=DrawLayer.Background ||
                !img.Pinned || !viewIds.Contains(img.OwnerViewId))))
            throw new InvalidOperationException("Committed source drawing evidence mismatch.");
        var report=new {schemaVersion=1,source="Revit committed native Wire elements",conceptOnly=true,notToScale=true,
            connectedElectricalSystems=false,physicalBxModeled=false,fireAlarmConnections=0,alarmSymbols=alarmCount,
            alarmReviewPathCount,alarmReviewSegmentCount,viewCount=viewIds.Count,wireCount=wires.Length,wires,
            presentationVersion=2,presentation="exact input polyline segments with graphic device symbols",
            nativeWiresHiddenInPresentation=true,architectureBackground=reference==null?"normalized wall trace only":"registered imported source image",
            referenceImageCount=referenceIds.Count,referenceImageElementIds=referenceIds.Select(id=>id.Value).ToArray(),
            powerMarkers,lightingMarkers,unplacedLabels};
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
