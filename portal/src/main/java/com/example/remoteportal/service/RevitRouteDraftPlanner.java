package com.example.remoteportal.service;

import java.util.ArrayList;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Locale;
import static com.example.remoteportal.service.InstallationRoutePlanner.*;

/**
 * Measured-grid conduit-bank concept to the existing Revit drafting contract.
 * No Revit/APS calls, no code lookup, no construction approval or fitting model.
 * Dimensions and limits must be explicitly confirmed by the operator.
 */
public final class RevitRouteDraftPlanner {
    private RevitRouteDraftPlanner() {}
    private static final double EPS = 1e-8;
    private static final double MIN_SEGMENT_M = .02;
    private static final int MAX_CONDUITS = 24;
    private static final int MAX_DRAFT_LINES = 2000;

    public record Wall(Point start, Point end) {}
    public record ConduitSpec(String label, int quantity, double outsideDiameterM,
        double stockLengthM, double maxSupportSpacingM, double maxEndDistanceM) {}
    public record BankRequest(Request geometry, List<Wall> walls, List<ConduitSpec> conduits,
        double edgeGapM, boolean dimensionsConfirmed) {}
    public record XY(double x, double y) {}
    public record Line(List<Double> a, List<Double> b, String role) {}
    public record Label(List<Double> at, String text) {}
    public record Draft(String units, List<Line> lines, List<Label> labels) {}
    public record Support(int segment, XY position) {}
    public record Pipe(int number, String label, double outsideDiameterM, double offsetM,
        List<XY> points, double centrelineM, int straightStockPieces, int straightCouplings,
        List<Support> supportPositions) {}
    public record SizeTakeoff(ConduitSpec input, int conduitCount, double totalCentrelineM,
        int straightStockPieces, int straightCouplings, int individualSupportClamps) {}
    public record Takeoff(double totalCentrelineM, int straightStockPieces,
        int straightCouplings, int individualSupportClamps, List<SizeTakeoff> bySize) {}
    public record Option(String preference, List<XY> bankCentreline, List<Pipe> pipes,
        Takeoff takeoff, Draft draft) {}
    public record Result(double bankWidthM, List<Option> options, List<String> rejectedCandidates, String notice) {}
    private record OrderedPipe(ConduitSpec spec, double offset) {}
    private record Rect(double x1,double y1,double x2,double y2) {}

    public static Result plan(BankRequest request) {
        if (request == null || !request.dimensionsConfirmed || request.geometry == null)
            throw bad("Confirm the measured grid and conduit dimensions first.");
        Request base=request.geometry;
        if (!"CONDUIT".equals(base.kind()))
            throw bad("This drafting adapter currently supports conduit banks only.");
        if (request.conduits == null || request.conduits.isEmpty() ||
                !inRange(request.edgeGapM,0.005,0.5))
            throw bad("Enter conduit sizes and a confirmed edge-to-edge gap.");
        List<ConduitSpec> expanded=new ArrayList<>();
        double width=0;
        for (ConduitSpec spec:request.conduits) {
            if (spec == null || spec.label==null || spec.label.isBlank() || spec.label.length()>36 ||
                    spec.label.chars().anyMatch(Character::isISOControl) ||
                    spec.quantity<1 || spec.quantity>MAX_CONDUITS ||
                    !inRange(spec.outsideDiameterM,.01,.2) ||
                    !inRange(spec.stockLengthM,.5,12) ||
                    !inRange(spec.maxSupportSpacingM,.1,6) ||
                    !inRange(spec.maxEndDistanceM,.025,3))
                throw bad("Enter confirmed outside diameter, stock length and support limits for every size.");
            if (expanded.size()+spec.quantity>MAX_CONDUITS)
                throw bad("Use at most 24 conduits per bank.");
            for (int i=0;i<spec.quantity;i++) {
                if (!expanded.isEmpty()) width+=request.edgeGapM;
                width+=spec.outsideDiameterM;
                expanded.add(spec);
            }
        }
        if (width>2) throw bad("The measured-grid engine supports a bank up to 2 m wide.");
        List<OrderedPipe> ordered=new ArrayList<>();
        double outside=-width/2;
        for (ConduitSpec spec:expanded) {
            ordered.add(new OrderedPipe(spec,outside+spec.outsideDiameterM/2));
            outside+=spec.outsideDiameterM+request.edgeGapM;
        }

        List<Wall> walls=request.walls == null ? List.of() : request.walls;
        List<Obstacle> keepouts=base.obstacles()==null ? List.of() : base.obstacles();
        if (walls.size()+keepouts.size()>50) throw bad("At most 50 walls and keep-outs combined.");
        if (keepouts.stream().anyMatch(o->o==null)) throw bad("Keep-outs cannot be null.");
        List<Obstacle> obstacles=new ArrayList<>(keepouts);
        for (Wall wall:walls) {
            if (wall==null || wall.start==null || wall.end==null || wall.start.equals(wall.end) ||
                    (wall.start.x()!=wall.end.x() && wall.start.y()!=wall.end.y()))
                throw bad("Walls must be nonzero horizontal or vertical measured-grid lines.");
            obstacles.add(new Obstacle(wall.start.x(),wall.start.y(),wall.end.x(),wall.end.y()));
        }
        Request search=new Request(base.columns(),base.rows(),base.stepM(),base.start(),base.end(),
            List.copyOf(obstacles),base.clearanceM(),width,"CONDUIT");
        InstallationRoutePlanner.Result routes=InstallationRoutePlanner.plan(search);
        List<Option> options=new ArrayList<>();
        List<String> rejected=new ArrayList<>();
        if(routes.routes().isEmpty()) rejected.add("No measured-grid centreline fits the full bank envelope.");
        for (Route route:routes.routes()) {
            // Bound post-routing pairwise checks and the returned support schedule.
            if(route.points().size()>65 || route.centerlineM()>400) {rejected.add(route.preference()+": exceeds bounded concept complexity.");continue;}
            List<XY> centre=route.points().stream().map(p->xy(p,base.stepM())).toList();
            List<Pipe> pipes=new ArrayList<>();
            int supportCount=0;
            boolean feasible=true;
            String reason="";
            for (int i=0;i<ordered.size();i++) {
                OrderedPipe order=ordered.get(i);
                List<XY> shifted=offset(centre,order.offset);
                if (shifted==null || !validPipe(shifted,order.spec.outsideDiameterM,
                        search,obstacles,request.edgeGapM)) { feasible=false;reason="offset geometry, boundary or keep-out clearance";break; }
                Pipe pipe=takeoff(i+1,order,shifted);
                supportCount+=pipe.supportPositions.size();
                if(supportCount>12000) {feasible=false;reason="support schedule complexity";break;}
                for (Pipe other:pipes) {
                    if (!separated(pipe,other,request.edgeGapM)) {feasible=false;reason="individual conduit separation";break;}
                }
                if (!feasible) break;
                pipes.add(pipe);
            }
            if (!feasible) {rejected.add(route.preference()+": "+reason+".");continue;}
            Takeoff totals=totals(pipes,ordered);
            Draft draft=buildDraft(base,walls,keepouts,centre,pipes,width,request.edgeGapM,totals);
            if (draft!=null) options.add(new Option(route.preference(),centre,List.copyOf(pipes),totals,draft));
            else rejected.add(route.preference()+": exceeds Revit drafting line limit.");
        }
        return new Result(width,List.copyOf(options),List.copyOf(rejected),
            "CONCEPT ONLY. Sharp plan-view centrelines; offsets and keep-outs checked on measured geometry only. "+
            "Stock and straight couplings exclude bend geometry, waste, fittings and reuse. "+
            "Supports are individual preliminary straight-segment locations/clamps, not rack spacing, hardware or CEC/OESC approval. "+
            "Confirm actual dimensions, bend radius, elevation, pull limits, concealed services and structural support before installation. No option means the bounded candidate search could not prove a feasible concept.");
    }

    // Parallel offset orthogonal polylines; miter corners are a drafting convention, not elbows.
    private static List<XY> offset(List<XY> path,double offset) {
        if (path.size()<2) return null;
        List<XY> out=new ArrayList<>();
        for (int i=0;i<path.size();i++) {
            XY p=path.get(i);
            XY a=i>0 ? direction(path.get(i-1),p) : null;
            XY b=i<path.size()-1 ? direction(p,path.get(i+1)) : null;
            if (a!=null && b!=null && (Math.abs(a.x*b.x+a.y*b.y)>EPS)) return null;
            XY n=a==null ? normal(b) : b==null ? normal(a) : add(normal(a),normal(b));
            out.add(new XY(p.x+n.x*offset,p.y+n.y*offset));
        }
        for (int i=1;i<out.size();i++) {
            XY d=direction(path.get(i-1),path.get(i));
            XY a=out.get(i-1),b=out.get(i);
            if ((b.x-a.x)*d.x+(b.y-a.y)*d.y<MIN_SEGMENT_M ||
                Math.abs((b.x-a.x)*d.y-(b.y-a.y)*d.x)>EPS) return null;
        }
        return List.copyOf(out);
    }

    private static boolean validPipe(List<XY> pipe,double diameter,Request req,
            List<Obstacle> obstacles,double gap) {
        double envelope=diameter/2+req.clearanceM();
        double width=req.columns()*req.stepM(),height=req.rows()*req.stepM();
        for (XY p:pipe) {
            if (p.x<envelope-EPS || p.y<envelope-EPS ||
                    p.x>width-envelope+EPS || p.y>height-envelope+EPS) return false;
        }
        for (int i=1;i<pipe.size();i++) {
            Rect segment=rect(pipe.get(i-1),pipe.get(i));
            for (Obstacle o:obstacles) {
                Rect obstacle=rect(new XY(o.x1()*req.stepM(),o.y1()*req.stepM()),
                    new XY(o.x2()*req.stepM(),o.y2()*req.stepM()));
                if (distance(segment,obstacle)<envelope-EPS) return false;
            }
            // Nonadjacent segments must not collide even if a tight U-shaped offset folds inward.
            for (int j=1;j<i-1;j++) {
                if (distance(segment,rect(pipe.get(j-1),pipe.get(j)))<diameter+gap-EPS)
                    return false;
            }
        }
        return true;
    }

    private static boolean separated(Pipe a,Pipe b,double gap) {
        double separation=(a.outsideDiameterM+b.outsideDiameterM)/2+gap;
        for(int i=1;i<a.points.size();i++) for(int j=1;j<b.points.size();j++)
            if(distance(rect(a.points.get(i-1),a.points.get(i)),
                    rect(b.points.get(j-1),b.points.get(j)))<separation-EPS) return false;
        return true;
    }

    private static Pipe takeoff(int number,OrderedPipe p,List<XY> points) {
        double length=0;int stock=0,couplings=0;
        List<Support> supports=new ArrayList<>();
        for (int i=1;i<points.size();i++) {
            XY a=points.get(i-1),b=points.get(i);
            double l=Math.hypot(b.x-a.x,b.y-a.y);
            length+=l;
            int pieces=Math.max(1,(int)Math.ceil((l-EPS)/p.spec.stockLengthM));
            stock+=pieces;couplings+=pieces-1;
            // Divide the straight between its end supports; no support is placed on a corner.
            double end=Math.min(p.spec.maxEndDistanceM,l/2);
            double span=l-2*end;
            int intervals=span<EPS ? 0 : Math.max(1,(int)Math.ceil((span-EPS)/p.spec.maxSupportSpacingM));
            for(int k=0;k<=intervals;k++) {
                double t=(end+(intervals==0?0:span*k/intervals))/l;
                supports.add(new Support(i,new XY(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t)));
            }
        }
        return new Pipe(number,p.spec.label,p.spec.outsideDiameterM,p.offset,points,length,stock,couplings,
            List.copyOf(supports));
    }

    private static Takeoff totals(List<Pipe> pipes,List<OrderedPipe> ordered) {
        Map<ConduitSpec,List<Pipe>> groups=new LinkedHashMap<>();
        for(int i=0;i<pipes.size();i++) groups.computeIfAbsent(ordered.get(i).spec,k->new ArrayList<>()).add(pipes.get(i));
        List<SizeTakeoff> bySize=new ArrayList<>();
        for(var entry:groups.entrySet()) {
            List<Pipe> group=entry.getValue();
            ConduitSpec original=entry.getKey();
            ConduitSpec config=new ConduitSpec(original.label,group.size(),original.outsideDiameterM,original.stockLengthM,
                original.maxSupportSpacingM,original.maxEndDistanceM);
            bySize.add(new SizeTakeoff(config,group.size(),group.stream().mapToDouble(Pipe::centrelineM).sum(),
                group.stream().mapToInt(Pipe::straightStockPieces).sum(),group.stream().mapToInt(Pipe::straightCouplings).sum(),
                group.stream().mapToInt(p->p.supportPositions.size()).sum()));
        }
        return new Takeoff(pipes.stream().mapToDouble(Pipe::centrelineM).sum(),
            pipes.stream().mapToInt(Pipe::straightStockPieces).sum(),pipes.stream().mapToInt(Pipe::straightCouplings).sum(),
            pipes.stream().mapToInt(p->p.supportPositions.size()).sum(),List.copyOf(bySize));
    }

    private static Draft buildDraft(Request base,List<Wall> walls,List<Obstacle> keepouts,
            List<XY> centre,List<Pipe> pipes,double width,double gap,Takeoff totals) {
        List<Line> lines=new ArrayList<>();
        double w=base.columns()*base.stepM(),h=base.rows()*base.stepM();
        rectangle(lines,new XY(0,0),new XY(w,h),"wall");
        for(Wall wall:walls) line(lines,xy(wall.start,base.stepM()),xy(wall.end,base.stepM()),"wall");
        for(Obstacle obstacle:keepouts) rectangle(lines,
            new XY(obstacle.x1()*base.stepM(),obstacle.y1()*base.stepM()),
            new XY(obstacle.x2()*base.stepM(),obstacle.y2()*base.stepM()),"obstacle");
        for(Pipe p:pipes) for(int i=1;i<p.points.size();i++)
            line(lines,p.points.get(i-1),p.points.get(i),"route");
        if(lines.size()>MAX_DRAFT_LINES) return null;
        List<Label> labels=new ArrayList<>();
        XY first=centre.getFirst(),last=centre.getLast();
        labels.add(new Label(vector(new XY(first.x,first.y-.35)),"START - bank ends indicative"));
        labels.add(new Label(vector(new XY(last.x,last.y+.35)),"END - terminations TBD"));
        // Keep the drawing legible without labelling every individual line; the schedule is separate.
        // Use the plan's top edge for a concise legend/summary (within Revit's +/-200 m bound).
        double y=h+.65;
        labels.add(new Label(vector(new XY(0,y)),String.format(Locale.ROOT,
            "%d conduits | bank %.0f mm | edge gap %.0f mm",pipes.size(),width*1000,gap*1000)));
        labels.add(new Label(vector(new XY(0,y+.45)),String.format(Locale.ROOT,
            "Sharp centreline %.2f m total | stock pieces %d | straight couplings %d | clamps %d",
            totals.totalCentrelineM,totals.straightStockPieces,totals.straightCouplings,totals.individualSupportClamps)));
        labels.add(new Label(vector(new XY(0,y+.9)),
            "Red: keep-out | grey: measured walls | blue: individual concept centrelines"));
        if(totals.bySize.size()<=4) {
            for(int i=0;i<totals.bySize.size();i++){
                SizeTakeoff size=totals.bySize.get(i);
                labels.add(new Label(vector(new XY(0,y+1.35+i*.45)),String.format(Locale.ROOT,
                    "%d x %s | %.2f m | %d sticks | %d couplings | %d clamps",
                    size.conduitCount,size.input.label,size.totalCentrelineM,size.straightStockPieces,
                    size.straightCouplings,size.individualSupportClamps)));
            }
        }
        return new Draft("m",List.copyOf(lines),List.copyOf(labels));
    }

    private static void rectangle(List<Line> out,XY a,XY b,String role) {
        if(Math.abs(a.x-b.x)<EPS || Math.abs(a.y-b.y)<EPS) {line(out,a,b,role);return;}
        XY c=new XY(b.x,a.y),d=new XY(a.x,b.y);
        line(out,a,c,role);line(out,c,b,role);line(out,b,d,role);line(out,d,a,role);
    }
    private static void line(List<Line> out,XY a,XY b,String role) {
        if(Math.hypot(a.x-b.x,a.y-b.y)>=MIN_SEGMENT_M)out.add(new Line(vector(a),vector(b),role));
    }
    private static List<Double> vector(XY p){return List.of(p.x,p.y);}
    private static XY xy(Point p,double step){return new XY(p.x()*step,p.y()*step);}
    private static XY direction(XY a,XY b){return new XY(Math.signum(b.x-a.x),Math.signum(b.y-a.y));}
    private static XY normal(XY p){return new XY(-p.y,p.x);}
    private static XY add(XY a,XY b){return new XY(a.x+b.x,a.y+b.y);}
    private static Rect rect(XY a,XY b){return new Rect(Math.min(a.x,b.x),Math.min(a.y,b.y),Math.max(a.x,b.x),Math.max(a.y,b.y));}
    private static double distance(Rect a,Rect b){
        double x=Math.max(0,Math.max(a.x1-b.x2,b.x1-a.x2));
        double y=Math.max(0,Math.max(a.y1-b.y2,b.y1-a.y2));
        return Math.hypot(x,y);
    }
    private static boolean inRange(double v,double low,double high){return Double.isFinite(v)&&v>=low&&v<=high;}
    private static IllegalArgumentException bad(String text){return new IllegalArgumentException(text);}
}
