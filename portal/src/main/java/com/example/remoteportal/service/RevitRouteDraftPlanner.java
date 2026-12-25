package com.example.remoteportal.service;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Locale;
import java.util.Objects;
import java.util.function.Supplier;
import java.util.stream.Stream;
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
    private static final int MAX_WAYPOINTS = 4;
    private static final int MAX_PULL_POINTS = 30;

    public record Wall(Point start, Point end) {}
    public record ConduitSpec(String label, int quantity, double outsideDiameterM,
        double stockLengthM, double maxSupportSpacingM, double maxEndDistanceM, Double bendRadiusM) {
        /** Without a measured bend radius corners stay sharp and no bent length is given. */
        public ConduitSpec(String label,int quantity,double outsideDiameterM,double stockLengthM,
                double maxSupportSpacingM,double maxEndDistanceM) {
            this(label,quantity,outsideDiameterM,stockLengthM,maxSupportSpacingM,maxEndDistanceM,null);
        }
    }
    /** Optional run conditions. Every value is the operator's; none is a code allowance. */
    public record RunPlan(List<Point> waypoints, Double runHeightM, Double startHeightM, Double endHeightM,
        Double maxBendDegrees, Double maxPullLengthM) {}
    public record BankRequest(Request geometry, List<Wall> walls, List<ConduitSpec> conduits,
        double edgeGapM, boolean dimensionsConfirmed, RunPlan run) {
        public BankRequest(Request geometry,List<Wall> walls,List<ConduitSpec> conduits,double edgeGapM,boolean dimensionsConfirmed) {
            this(geometry,walls,conduits,edgeGapM,dimensionsConfirmed,null);
        }
    }
    public record XY(double x, double y) {}
    public record Line(List<Double> a, List<Double> b, String role) {}
    public record Label(List<Double> at, String text) {}
    public record Draft(String units, List<Line> lines, List<Label> labels) {}
    public record Support(int segment, XY position) {}
    public record Pipe(int number, String label, double outsideDiameterM, double offsetM,
        List<XY> points, double centrelineM, int straightStockPieces, int straightCouplings,
        List<Support> supportPositions, Double bendRadiusM, Double developedM, Integer minimumBentPieces) {}
    public record SizeTakeoff(ConduitSpec input, int conduitCount, double totalCentrelineM,
        int straightStockPieces, int straightCouplings, int individualSupportClamps,
        Double developedM, Integer minimumBentPieces) {}
    public record Takeoff(double totalCentrelineM, int straightStockPieces,
        int straightCouplings, int individualSupportClamps, List<SizeTakeoff> bySize,
        Double developedM, Integer minimumBentPieces) {}
    public record PullPoint(int number, XY position, Double heightM, double distanceM, String reason) {}
    public record PullSection(int number, double lengthM, int bends, double bendDegrees) {}
    /** Per-conduit bends, and pull sections measured on the longest conduit in the bank. */
    public record RunSummary(int bendsPerConduit, double bendDegrees, double startDropM, double endDropM,
        double longestConduitM, List<PullPoint> pullPoints, List<PullSection> sections, String pullStatus) {}
    public record Option(String preference, List<XY> bankCentreline, List<Pipe> pipes,
        Takeoff takeoff, Draft draft, RunSummary run) {}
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
                    !inRange(spec.maxEndDistanceM,.025,3) ||
                    (spec.bendRadiusM!=null && !inRange(spec.bendRadiusM,.03,1.5)))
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
        RunPlan run=checkedRun(request.run,base);
        List<Point> via=run.waypoints;
        double startDrop=drop(run,run.startHeightM),endDrop=drop(run,run.endHeightM);
        long radii=expanded.stream().filter(c->c.bendRadiusM!=null).count();
        if (radii!=0 && radii!=expanded.size()) throw bad("Enter a bend radius for every conduit size, or leave them all blank.");
        double radius=expanded.stream().mapToDouble(RevitRouteDraftPlanner::radius).max().orElse(0);
        if ((startDrop>0 && startDrop<radius) || (endDrop>0 && endDrop<radius))
            throw bad("A height change is shorter than the entered bend radius.");
        Request search=new Request(base.columns(),base.rows(),base.stepM(),base.start(),base.end(),
            List.copyOf(obstacles),base.clearanceM(),width,"CONDUIT");
        // Validates the grid and endpoints too. Its routes are used whenever the whole bank fits them.
        List<Route> simple=InstallationRoutePlanner.plan(search).routes();
        double envelope=search.clearanceM()+width/2;
        double smallest=expanded.stream().mapToDouble(ConduitSpec::outsideDiameterM).min().orElse(0)/2+search.clearanceM();
        // A bend cuts inside its corner, towards a keep-out on the inside of the turn.
        double cornerExtra=Math.max(0,(1-Math.sqrt(.5))*(radius-smallest));
        double startBend=startDrop>0?radius:0,endBend=endDrop>0?radius:0,room=width+request.edgeGapM;
        var roomy=new BankRouteSearch.Legs(startBend+radius+width/2,2*radius+room,endBend+radius+width/2);
        var tight=new BankRouteSearch.Legs(startBend+radius,2*radius,endBend+radius);
        List<Option> options=new ArrayList<>();
        List<String> rejected=new ArrayList<>();
        boolean searchedShortest=false;
        for (String preference:List.of("Shortest centreline","Fewest corners")) {
            long penalty=preference.startsWith("Fewest")?1_000_000:0;
            List<Supplier<List<Point>>> candidates=new ArrayList<>();
            if (via.isEmpty() && !simple.isEmpty())
                candidates.add(()->(penalty>0?simple.getLast():simple.getFirst()).points());
            for (double extra:cornerExtra>0?new double[]{0,cornerExtra}:new double[]{0})
                for (var legs:List.of(roomy,tight))
                    candidates.add(()->BankRouteSearch.find(search,envelope+extra,legs,via,penalty));
            String reason=null;
            boolean found=false;
            for (var candidate:candidates) {
                List<Point> points=candidate.get();
                if (points==null) continue;
                List<XY> centre=points.stream().map(p->xy(p,base.stepM())).toList();
                List<Pipe> pipes=new ArrayList<>();
                String problem=fit(centre,ordered,search,obstacles,request.edgeGapM,startDrop,endDrop,pipes);
                if (problem!=null) {if(reason==null)reason=problem;continue;}
                found=true;
                double plan=length(centre);
                // A searched "shortest" route that is no shorter and has more bends is not a real alternative.
                if (penalty>0 && searchedShortest && !options.isEmpty() &&
                        options.getFirst().bankCentreline.size()>centre.size() && length(options.getFirst().bankCentreline)>=plan-EPS)
                    options.clear();
                if (penalty==0) searchedShortest=candidate!=candidates.getFirst() || simple.isEmpty() || !via.isEmpty();
                // Two equal answers add nothing to compare.
                if (options.stream().anyMatch(o->o.bankCentreline.size()==centre.size() && Math.abs(length(o.bankCentreline)-plan)<EPS)) break;
                Takeoff totals=totals(pipes,ordered);
                RunSummary summary=summarize(centre,pipes,run,startDrop,endDrop,radius);
                Draft draft=buildDraft(base,walls,keepouts,centre,pipes,width,request.edgeGapM,totals,summary);
                if (draft!=null) options.add(new Option(preference,centre,List.copyOf(pipes),totals,draft,summary));
                else rejected.add(preference+": exceeds Revit drafting line limit.");
                break;
            }
            if (!found) rejected.add(preference+": "+(reason==null?
                "no path fits the full "+Math.round(width*1000)+" mm bank with its clearance":reason)+".");
        }
        return new Result(width,List.copyOf(options),List.copyOf(rejected),
            "CONCEPT ONLY. "+(radius>0?"Bends use your entered centreline radius.":"Sharp plan-view centrelines.")+" Offsets and keep-outs checked on measured geometry only. "+
            "Stock and straight couplings exclude bend geometry, waste, fittings and reuse. "+
            "Supports are individual preliminary straight-segment locations/clamps, not rack spacing, hardware or CEC/OESC approval. "+
            "Bend and pull limits are the values you entered, not a code decision; pull points do not size a box or check cable tension. "+
            "Confirm actual dimensions, bend radius, elevation, pull limits, concealed services and structural support before installation. No option means the bounded candidate search could not prove a feasible concept.");
    }

    private static double radius(ConduitSpec spec) {return spec.bendRadiusM==null?0:spec.bendRadiusM;}
    private static double drop(RunPlan run,Double height) {
        double d=height==null?0:Math.abs(height-run.runHeightM);
        return d<EPS?0:d;
    }
    private static double length(List<XY> path) {
        double sum=0;
        for (int i=1;i<path.size();i++) sum+=Math.hypot(path.get(i).x-path.get(i-1).x,path.get(i).y-path.get(i-1).y);
        return sum;
    }

    private static RunPlan checkedRun(RunPlan run,Request base) {
        if (run==null) return new RunPlan(List.of(),null,null,null,null,null);
        List<Point> via=run.waypoints==null?List.of():run.waypoints;
        if (via.size()>MAX_WAYPOINTS) throw bad("Use at most "+MAX_WAYPOINTS+" pass-through points.");
        for (Point p:via) if (p==null || p.x()<0 || p.y()<0 || p.x()>base.columns() || p.y()>base.rows() ||
                p.equals(base.start()) || p.equals(base.end()))
            throw bad("Pass-through points must be inside the room and away from the start and end.");
        long heights=Stream.of(run.runHeightM,run.startHeightM,run.endHeightM).filter(Objects::nonNull).count();
        if (heights!=0 && heights!=3) throw bad("Enter the run, start and end heights together, or leave all three blank.");
        for (Double height:Arrays.asList(run.runHeightM,run.startHeightM,run.endHeightM))
            if (height!=null && !inRange(height,0,60)) throw bad("Heights must be 0 to 60 m.");
        if (run.maxBendDegrees!=null && !inRange(run.maxBendDegrees,90,720)) throw bad("The bend limit must be 90 to 720 degrees.");
        if (run.maxPullLengthM!=null && !inRange(run.maxPullLengthM,3,400)) throw bad("The pull length limit must be 3 to 400 m.");
        return new RunPlan(List.copyOf(via),run.runHeightM,run.startHeightM,run.endHeightM,run.maxBendDegrees,run.maxPullLengthM);
    }

    /** Fills pipes and returns null when the whole bank fits, otherwise a plain reason. */
    private static String fit(List<XY> centre,List<OrderedPipe> ordered,Request search,List<Obstacle> obstacles,
            double gap,double startDrop,double endDrop,List<Pipe> pipes) {
        // Bound post-routing pairwise checks and the returned support schedule.
        if (centre.size()>65 || length(centre)>400) return "exceeds bounded concept complexity";
        int supports=0;
        for (int i=0;i<ordered.size();i++) {
            OrderedPipe order=ordered.get(i);
            List<XY> shifted=offset(centre,order.offset);
            if (shifted==null) return "a straight section is too short to turn the full bank";
            if (!validPipe(shifted,order.spec.outsideDiameterM,search,obstacles,gap))
                return "a conduit would come too close to a wall, keep-out or room edge";
            double radius=radius(order.spec);
            if (radius>0) {
                for (int j=1;j<shifted.size();j++) {
                    int bends=(j>1 || startDrop>0?1:0)+(j<shifted.size()-1 || endDrop>0?1:0);
                    if (length(shifted.subList(j-1,j+1))<bends*radius-EPS) return "a straight section is too short for the entered bend radius";
                }
                if (!bendsClear(shifted,order.spec.outsideDiameterM/2+search.clearanceM(),radius,search.stepM(),obstacles))
                    return "a bend would cut too close to a wall or keep-out";
            }
            Pipe pipe=takeoff(i+1,order,shifted,startDrop,endDrop);
            supports+=pipe.supportPositions.size();
            if (supports>12000) return "support schedule complexity";
            for (int k=0;k<pipes.size();k++)
                if (!separated(pipes.get(k),pipe,gap) || !bendsSeparated(centre,ordered.get(k),order,gap))
                    return "conduits would be closer together than the entered gap";
            pipes.add(pipe);
        }
        return null;
    }

    /** Points along the quarter bend that replaces corner i, from tangent to tangent. */
    private static List<XY> arc(List<XY> path,int i,double radius,int steps) {
        XY corner=path.get(i),in=direction(path.get(i-1),corner),out=direction(corner,path.get(i+1));
        XY centre=new XY(corner.x+(out.x-in.x)*radius,corner.y+(out.y-in.y)*radius);
        List<XY> points=new ArrayList<>();
        for (int k=0;k<=steps;k++) {
            double t=Math.PI/2*k/steps,sin=Math.sin(t),cos=Math.cos(t);
            points.add(new XY(centre.x+(in.x*sin-out.x*cos)*radius,centre.y+(in.y*sin-out.y*cos)*radius));
        }
        return points;
    }

    private static boolean bendsClear(List<XY> pipe,double envelope,double radius,double step,List<Obstacle> obstacles) {
        for (int i=1;i<pipe.size()-1;i++) for (XY p:arc(pipe,i,radius,32)) for (Obstacle o:obstacles)
            if (distance(rect(p,p),rect(new XY(o.x1()*step,o.y1()*step),new XY(o.x2()*step,o.y2()*step)))<envelope-1e-6) return false;
        return true;
    }

    /**
     * Side by side bends are closest either on the straights (already checked) or at 45 degrees, where
     * each arc sits radius*(sqrt2-1) inside its corner. A large outside bend can close on a small inside one.
     */
    private static boolean bendsSeparated(List<XY> centre,OrderedPipe a,OrderedPipe b,double gap) {
        double needed=(a.spec.outsideDiameterM+b.spec.outsideDiameterM)/2+gap,apart=Math.abs(b.offset-a.offset);
        for (int i=1;i<centre.size()-1;i++) {
            XY in=direction(centre.get(i-1),centre.get(i)),out=direction(centre.get(i),centre.get(i+1));
            // Positive offsets lie along normal(in); that is the inside of the bend when out points the same way.
            XY n=normal(in);
            boolean bInside=(n.x*out.x+n.y*out.y>0)==(b.offset>a.offset);
            double inside=radius(bInside?b.spec:a.spec),outside=radius(bInside?a.spec:b.spec);
            if (apart*Math.sqrt(2)+(inside-outside)*(Math.sqrt(2)-1)<needed-EPS) return false;
        }
        return true;
    }

    /** Places pull points so no section exceeds the operator's bend or length limit. */
    private static RunSummary summarize(List<XY> centre,List<Pipe> pipes,RunPlan run,double startDrop,double endDrop,double radius) {
        Pipe longest=pipes.stream().max(Comparator.comparingDouble(Pipe::centrelineM)).orElseThrow();
        List<Double> legs=new ArrayList<>();
        if (startDrop>0) legs.add(startDrop);
        for (int i=1;i<longest.points.size();i++) legs.add(length(longest.points.subList(i-1,i+1)));
        if (endDrop>0) legs.add(endDrop);
        double[] ends=new double[legs.size()];
        double total=0;
        for (int i=0;i<ends.length;i++) {total+=legs.get(i);ends[i]=total;}
        int bends=ends.length-1;
        List<PullPoint> points=new ArrayList<>();
        List<PullSection> sections=new ArrayList<>();
        String status=run.maxBendDegrees==null && run.maxPullLengthM==null?"NOT_CHECKED":"WITHIN_ENTERED_LIMITS";
        double from=0,tangent=Math.max(radius,.1);
        while (!status.equals("NOT_CHECKED")) {
            double stop=total;String reason=null;
            if (run.maxBendDegrees!=null) {
                int allowed=(int)Math.floor(run.maxBendDegrees/90+EPS),seen=0;
                for (int i=0;i<bends;i++) if (ends[i]>from && ++seen>allowed) {
                    stop=(Math.max(from,ends[i-1])+ends[i])/2;reason="BEND_LIMIT";break;
                }
            }
            if (run.maxPullLengthM!=null && from+run.maxPullLengthM<stop-EPS) {stop=from+run.maxPullLengthM;reason="LENGTH_LIMIT";}
            if (reason==null) break;
            // Keep the pull point on a straight, never in a bend.
            if (reason.equals("LENGTH_LIMIT"))
                for (int i=bends-1;i>=0;i--) if (Math.abs(stop-ends[i])<tangent-EPS) stop=ends[i]-tangent;
            if (stop<from+.1 || points.size()>=MAX_PULL_POINTS) {status="COULD_NOT_PLACE";break;}
            sections.add(section(sections.size()+1,from,stop,ends));
            points.add(pullPoint(points.size()+1,stop,reason,ends,legs,centre,run,startDrop));
            from=stop;
        }
        if (status.equals("COULD_NOT_PLACE")) {points.clear();sections.clear();from=0;}
        sections.add(section(sections.size()+1,from,total,ends));
        return new RunSummary(bends,bends*90.0,startDrop,endDrop,total,List.copyOf(points),List.copyOf(sections),status);
    }

    private static PullSection section(int number,double from,double to,double[] ends) {
        int bends=0;
        for (int i=0;i<ends.length-1;i++) if (ends[i]>from && ends[i]<to) bends++;
        return new PullSection(number,to-from,bends,bends*90.0);
    }

    private static PullPoint pullPoint(int number,double at,String reason,double[] ends,List<Double> legs,
            List<XY> centre,RunPlan run,double startDrop) {
        int leg=0;while (ends[leg]<at) leg++;
        double t=1-(ends[leg]-at)/legs.get(leg);
        int plan=leg-(startDrop>0?1:0);
        XY position;Double height=run.runHeightM;
        if (plan<0) {position=centre.getFirst();height=run.startHeightM+(run.runHeightM-run.startHeightM)*t;}
        else if (plan>=centre.size()-1) {position=centre.getLast();height=run.runHeightM+(run.endHeightM-run.runHeightM)*t;}
        else {
            XY a=centre.get(plan),b=centre.get(plan+1);
            position=new XY(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t);
        }
        return new PullPoint(number,position,height,at,reason);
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

    // Straight segments are numbered from 1; 0 is the start drop and points.size() the end drop.
    private static Pipe takeoff(int number,OrderedPipe p,List<XY> points,double startDrop,double endDrop) {
        double length=0;int stock=0,couplings=0,straights=0;
        List<Support> supports=new ArrayList<>();
        for (int i=0;i<=points.size();i++) {
            XY a=points.get(Math.max(0,i-1)),b=points.get(Math.min(points.size()-1,i));
            double l=i==0?startDrop:i==points.size()?endDrop:Math.hypot(b.x-a.x,b.y-a.y);
            if (l==0) continue;
            straights++;length+=l;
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
        // Each quarter bend replaces two radius-long tangents with a quarter circle.
        Double radius=p.spec.bendRadiusM;
        Double developed=radius==null?null:length-(straights-1)*radius*(2-Math.PI/2);
        Integer bent=developed==null?null:(int)Math.ceil((developed-EPS)/p.spec.stockLengthM);
        return new Pipe(number,p.spec.label,p.spec.outsideDiameterM,p.offset,points,length,stock,couplings,
            List.copyOf(supports),radius,developed,bent);
    }

    private static Takeoff totals(List<Pipe> pipes,List<OrderedPipe> ordered) {
        Map<ConduitSpec,List<Pipe>> groups=new LinkedHashMap<>();
        for(int i=0;i<pipes.size();i++) groups.computeIfAbsent(ordered.get(i).spec,k->new ArrayList<>()).add(pipes.get(i));
        List<SizeTakeoff> bySize=new ArrayList<>();
        for(var entry:groups.entrySet()) {
            List<Pipe> group=entry.getValue();
            ConduitSpec original=entry.getKey();
            ConduitSpec config=new ConduitSpec(original.label,group.size(),original.outsideDiameterM,original.stockLengthM,
                original.maxSupportSpacingM,original.maxEndDistanceM,original.bendRadiusM);
            bySize.add(new SizeTakeoff(config,group.size(),group.stream().mapToDouble(Pipe::centrelineM).sum(),
                group.stream().mapToInt(Pipe::straightStockPieces).sum(),group.stream().mapToInt(Pipe::straightCouplings).sum(),
                group.stream().mapToInt(p->p.supportPositions.size()).sum(),developed(group),bentPieces(group)));
        }
        return new Takeoff(pipes.stream().mapToDouble(Pipe::centrelineM).sum(),
            pipes.stream().mapToInt(Pipe::straightStockPieces).sum(),pipes.stream().mapToInt(Pipe::straightCouplings).sum(),
            pipes.stream().mapToInt(p->p.supportPositions.size()).sum(),List.copyOf(bySize),
            developed(pipes),bentPieces(pipes));
    }
    private static Double developed(List<Pipe> pipes) {
        return pipes.stream().anyMatch(p->p.developedM==null)?null:pipes.stream().mapToDouble(Pipe::developedM).sum();
    }
    private static Integer bentPieces(List<Pipe> pipes) {
        return pipes.stream().anyMatch(p->p.minimumBentPieces==null)?null:pipes.stream().mapToInt(Pipe::minimumBentPieces).sum();
    }

    private static Draft buildDraft(Request base,List<Wall> walls,List<Obstacle> keepouts,
            List<XY> centre,List<Pipe> pipes,double width,double gap,Takeoff totals,RunSummary run) {
        List<Line> lines=new ArrayList<>();
        double w=base.columns()*base.stepM(),h=base.rows()*base.stepM();
        rectangle(lines,new XY(0,0),new XY(w,h),"wall");
        for(Wall wall:walls) line(lines,xy(wall.start,base.stepM()),xy(wall.end,base.stepM()),"wall");
        for(Obstacle obstacle:keepouts) rectangle(lines,
            new XY(obstacle.x1()*base.stepM(),obstacle.y1()*base.stepM()),
            new XY(obstacle.x2()*base.stepM(),obstacle.y2()*base.stepM()),"obstacle");
        int arcSteps=3;
        boolean rounded=pipes.getFirst().bendRadiusM!=null &&
            lines.size()+pipes.size()*(centre.size()-1+arcSteps*(centre.size()-2))+4*run.pullPoints.size()<=MAX_DRAFT_LINES;
        for(Pipe p:pipes) {
            List<XY> path=p.points;
            if(rounded) {
                path=new ArrayList<>();path.add(p.points.getFirst());
                for(int i=1;i<p.points.size()-1;i++) path.addAll(arc(p.points,i,p.bendRadiusM,
                    p.bendRadiusM*Math.PI/2/arcSteps<MIN_SEGMENT_M*1.2?1:arcSteps));
                path.add(p.points.getLast());
            }
            for(int i=1;i<path.size();i++) line(lines,path.get(i-1),path.get(i),"route");
        }
        // The Revit add-in accepts only its three existing line roles, so a pull point is a labelled square.
        for(PullPoint p:run.pullPoints) {
            double half=Math.max(.15,width/2+.05);
            rectangle(lines,new XY(p.position.x-half,p.position.y-half),new XY(p.position.x+half,p.position.y+half),"route");
        }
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
        for(PullPoint p:run.pullPoints) labels.add(new Label(vector(new XY(p.position.x+.3,p.position.y+.3)),
            String.format(Locale.ROOT,"PULL POINT %d - size box separately",p.number)));
        if(run.startDropM>0 || run.endDropM>0 || !run.pullStatus.equals("NOT_CHECKED") || totals.developedM!=null)
            labels.add(new Label(vector(new XY(0,y+1.35+(totals.bySize.size()<=4?totals.bySize.size():0)*.45)),String.format(Locale.ROOT,
                "Per conduit: %d x 90 deg bends | height change %.2f m start, %.2f m end | %d pull points",
                run.bendsPerConduit,run.startDropM,run.endDropM,run.pullPoints.size())));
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
