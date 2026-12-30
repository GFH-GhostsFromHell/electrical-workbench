package com.example.remoteportal.service;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import static com.example.remoteportal.service.InstallationRoutePlanner.*;
import static com.example.remoteportal.service.RevitRouteDraftPlanner.*;

/** Dependency-free test harness, also invoked by the Maven JUnit test. */
public final class RevitRouteDraftPlannerSelfTest {
    private static int checks;
    private static void check(boolean condition,String message) {
        checks++;if(!condition)throw new AssertionError(message);
    }
    private static void close(double actual,double expected,String message) {
        check(Math.abs(actual-expected)<1e-7,message+": expected "+expected+", got "+actual);
    }
    private static Request geom(int w,int h,double step,Point a,Point b,List<Obstacle> obstacles) {
        return new Request(w,h,step,a,b,obstacles,.05,.01,"CONDUIT");
    }
    private static ConduitSpec spec(String label,int quantity,double diameter) {
        return new ConduitSpec(label,quantity,diameter,3.048,1.5,.3);
    }
    private static void reject(Runnable fn,String why) {
        boolean rejected=false;
        try{fn.run();}catch(IllegalArgumentException e){rejected=true;}
        check(rejected,why);
    }
    static BankRequest hallway() {
        List<Wall> walls=List.of(
            wall(0,40,20,40),wall(30,40,160,40),wall(0,60,130,60),wall(140,60,160,60),
            wall(50,0,50,40),wall(100,0,100,40),wall(50,60,50,100),wall(100,60,100,100));
        // The wall gaps are measured 1 m openings. Keep-out is fictional HVAC.
        // Suite boundaries and walls are explicit restrictions; no image recognition.
        Request geometry=geom(160,100,.1,new Point(25,11),new Point(135,88),
            List.of(new Obstacle(70,55,90,59),new Obstacle(50,0,100,40),new Obstacle(50,60,100,100)));
        return new BankRequest(geometry,walls,List.of(spec("21 mm (3/4 in) EMT - illustrative OD",6,.0234),
            spec("27 mm (1 in) EMT - illustrative OD",4,.0295)),.020,true);
    }
    private static Wall wall(int x,int y,int a,int b){return new Wall(new Point(x,y),new Point(a,b));}
    /** Synthetic measured example for a field walk-down: new overhead conflict forces a reroute. */
    record WalkdownExample(BankRequest initial, RevitRouteDraftPlanner.Result initialResult,
                           BankRequest revised, RevitRouteDraftPlanner.Result revisedResult) {}
    static WalkdownExample walkdownExample() {
        var walls=List.of(wall(0,0,150,0),wall(150,0,150,80),wall(0,80,150,80),wall(0,0,0,80));
        var existing=List.of(new Obstacle(50,60,80,75),new Obstacle(95,5,125,20));
        var sizes=List.of(spec("21 mm (3/4 in) EMT - illustrative OD",4,.0234),
                spec("27 mm (1 in) EMT - illustrative OD",2,.0295));
        var initial=new BankRequest(geom(150,80,.1,new Point(10,40),new Point(140,40),existing),walls,sizes,.020,true);
        var newKeepouts=new ArrayList<>(existing);
        newKeepouts.add(new Obstacle(65,35,85,45));
        var revised=new BankRequest(geom(150,80,.1,new Point(10,40),new Point(140,40),newKeepouts),walls,sizes,.020,true);
        return new WalkdownExample(initial,plan(initial),revised,plan(revised));
    }
    private static void verifyWalkdown() {
        var x=walkdownExample();
        check(x.initialResult.options().size()==1,"walk-down direct route");
        check(x.revisedResult.options().size()==2,"walk-down compares two feasible reroutes around newly marked conflict");
        var before=x.initialResult.options().getFirst();
        var after=x.revisedResult.options().getFirst();
        close(x.revisedResult.bankWidthM(),.2526,"walk-down mixed bank width");
        close(before.takeoff().totalCentrelineM(),78,"six conduits across thirteen metres");
        check(after.takeoff().totalCentrelineM()>before.takeoff().totalCentrelineM(),"new obstruction increases route length");
        check(after.pipes().size()==6,"reroute preserves pipe bank");
        check(after.bankCentreline().size()==5,"shortest candidate has three plan-view turns");
        var fewer=x.revisedResult.options().getLast();
        check(fewer.preference().equals("Fewest corners")&&fewer.bankCentreline().size()==4,
              "second candidate removes one plan-view turn");
        close(fewer.takeoff().totalCentrelineM(),87.6976,"revised mixed-bank total");
        check(fewer.takeoff().straightStockPieces()==42,"revised stock estimate");
        check(fewer.takeoff().straightCouplings()==24,"revised straight couplings");
        check(fewer.takeoff().individualSupportClamps()==84,"revised clamp estimate");
        for(var pipe:after.pipes()) {
            for(int i=1;i<pipe.points().size();i++){
                XY a=pipe.points().get(i-1),b=pipe.points().get(i);
                // Any horizontal segment crossing the conflict must be outside its clearance envelope.
                if(Math.abs(a.y()-b.y())<1e-8&&Math.min(a.x(),b.x())<8.5&&Math.max(a.x(),b.x())>6.5)
                    check(a.y()<=3.5-.05-pipe.outsideDiameterM()/2+1e-8 ||
                          a.y()>=4.5+.05+pipe.outsideDiameterM()/2-1e-8,"walk-down conflict cleared");
            }
        }
    }
    /** Synthetic room with drops, a bend radius and a pull limit. Values are illustrative only. */
    record RunExample(BankRequest request,RevitRouteDraftPlanner.Result result) {}
    static RunExample runExample() {
        var request=run(geom(100,80,.1,new Point(10,10),new Point(90,70),List.of(new Obstacle(40,0,50,50))),
            List.of(bent(3,.0234,.15)),new RunPlan(List.of(new Point(30,60)),3.0,1.2,.5,360.0,8.0));
        return new RunExample(request,plan(request));
    }
    private static ConduitSpec bent(int quantity,double diameter,Double radius) {
        return new ConduitSpec("Bent "+diameter,quantity,diameter,3,1.5,.3,radius);
    }
    private static BankRequest run(Request g,List<ConduitSpec> sizes,RunPlan run) {
        return new BankRequest(g,List.of(),sizes,.02,true,run);
    }
    private static RunPlan limits(Double degrees,Double length) {return new RunPlan(List.of(),null,null,null,degrees,length);}
    private static void clear(RevitRouteDraftPlanner.Result r,Request g,double gap) {
        double w=g.columns()*g.stepM(),h=g.rows()*g.stepM();
        for(var o:r.options()) for(Pipe p:o.pipes()) for(int i=1;i<p.points().size();i++) {
            XY a=p.points().get(i-1),b=p.points().get(i);
            double e=p.outsideDiameterM()/2+g.clearanceM()-1e-7;
            for(int k=0;k<=200;k++) {
                double x=a.x()+(b.x()-a.x())*k/200,y=a.y()+(b.y()-a.y())*k/200;
                check(x>=e&&y>=e&&x<=w-e&&y<=h-e,"pipe stays inside the room");
                for(var ob:g.obstacles()) {
                    double dx=Math.max(0,Math.max(ob.x1()*g.stepM()-x,x-ob.x2()*g.stepM()));
                    double dy=Math.max(0,Math.max(ob.y1()*g.stepM()-y,y-ob.y2()*g.stepM()));
                    check(Math.hypot(dx,dy)>=e,"pipe clears keep-out");
                }
            }
        }
    }
    /** Hand-worked bend, drop, pass-through and pull-point cases. */
    private static void verifyRuns() {
        // These returned no route before: the search did not know the bank's width at the room edge or at a jog.
        var strip=geom(80,60,.1,new Point(10,20),new Point(70,20),List.of(new Obstacle(35,4,45,40)));
        var r=plan(run(strip,List.of(spec("A",6,.0234)),null));
        check(!r.options().isEmpty(),"bank goes around the open side instead of failing in the edge strip");clear(r,strip,.02);
        var jog=geom(80,60,.1,new Point(10,30),new Point(70,32),List.of());
        r=plan(run(jog,List.of(spec("A",10,.0234)),null));
        check(!r.options().isEmpty(),"offset end point is reached with legs long enough for the bank");clear(r,jog,.02);

        // One 90 at 0.15 m radius: 4 m + 3 m sharp, less 2 x 0.15, plus a quarter circle of 0.235619449 m.
        var corner=geom(80,60,.1,new Point(10,10),new Point(50,40),List.of());
        var one=plan(run(corner,List.of(bent(1,.02,.15)),null)).options().getFirst();
        close(one.takeoff().totalCentrelineM(),7,"sharp length is unchanged");
        close(one.takeoff().developedM(),6.935619449019235,"bent length of one quarter bend");
        check(one.takeoff().minimumBentPieces()==3,"6.94 m needs three 3 m lengths");
        check(one.run().bendsPerConduit()==1&&one.run().bendDegrees()==90,"one quarter bend");
        check(one.run().pullStatus().equals("NOT_CHECKED")&&one.run().pullPoints().isEmpty(),"no limits entered, nothing claimed");
        var sharp=plan(run(corner,List.of(bent(1,.02,null)),null)).options().getFirst();
        check(sharp.takeoff().developedM()==null&&sharp.takeoff().minimumBentPieces()==null,"no radius, no bent length");
        check(one.draft().lines().stream().filter(l->l.role().equals("route")).count()==5,"two straights and three chords drawn");
        for(var l:one.draft().lines()) check(Math.hypot(l.a().get(0)-l.b().get(0),l.a().get(1)-l.b().get(1))>=.02,"no line too short for Revit");

        // Run at 3 m, down to 1.2 m at the start and 0.5 m at the end: +1.8 m, +2.5 m, +2 bends.
        var drops=plan(run(corner,List.of(bent(1,.02,.15)),new RunPlan(List.of(),3.0,1.2,.5,360.0,null))).options().getFirst();
        close(drops.takeoff().totalCentrelineM(),11.3,"height changes add conduit");
        close(drops.takeoff().developedM(),11.3-3*(.3-.2356194490192345),"three bends taken off");
        check(drops.run().bendsPerConduit()==3&&drops.run().sections().size()==1,"270 degrees stays in one section");
        var tight=plan(run(corner,List.of(bent(1,.02,.15)),new RunPlan(List.of(),3.0,1.2,.5,180.0,null))).options().getFirst();
        check(tight.run().pullPoints().size()==1&&tight.run().sections().size()==2,"270 degrees over a 180 degree limit needs one pull point");
        check(tight.run().pullPoints().getFirst().reason().equals("BEND_LIMIT"),"reason given");
        XY turn=tight.bankCentreline().get(1);
        double firstLeg=Math.hypot(turn.x()-1,turn.y()-1); // Either the 4 m or the 3 m leg may come first.
        close(tight.run().pullPoints().getFirst().distanceM(),1.8+firstLeg+(7-firstLeg)/2,"halfway along the straight before the third bend");
        close(tight.run().pullPoints().getFirst().heightM(),3,"at run height");
        check(tight.run().sections().stream().allMatch(s->s.bendDegrees()<=180),"each section within the limit");
        close(tight.run().sections().stream().mapToDouble(PullSection::lengthM).sum(),11.3,"sections add up");

        // Length limit: 6 m straight in 3 m pulls has one pull point, exactly halfway.
        var six=plan(run(geom(100,60,.1,new Point(10,30),new Point(70,30),List.of()),List.of(bent(1,.02,null)),limits(360.0,3.0))).options().getFirst();
        check(six.run().pullPoints().size()==1,"exact multiple does not add an extra pull point");
        close(six.run().pullPoints().getFirst().position().x(),4,"pull point position");
        // A length limit landing on the bend moves back to a straight, one radius before it.
        var back=plan(run(corner,List.of(bent(1,.02,.15)),limits(null,firstLeg))).options().getFirst();
        close(back.run().pullPoints().getFirst().distanceM(),firstLeg-.15,"pull point kept off the bend");
        check(back.run().sections().stream().allMatch(s->s.lengthM()<=firstLeg+1e-8),"sections within length limit");

        // Pass-through points are honoured and lengthen the run.
        var via=plan(run(corner,List.of(bent(2,.02,.15)),new RunPlan(List.of(new Point(30,50)),null,null,null,null,null)));
        check(!via.options().isEmpty(),"pass-through route found");
        for(var o:via.options()) {
            boolean hit=false;var c=o.bankCentreline();
            for(int i=1;i<c.size();i++) {
                XY a=c.get(i-1),b=c.get(i);
                hit|=Math.min(a.x(),b.x())<=3+1e-8&&Math.max(a.x(),b.x())>=3-1e-8&&Math.min(a.y(),b.y())<=5+1e-8&&Math.max(a.y(),b.y())>=5-1e-8;
            }
            check(hit,"route passes through the marked point");
        }
        clear(via,corner,.02);

        // Inside-corner clearance: a 1 m radius cuts 0.41 m inside its corner, so the turn must swing wider.
        var inside=geom(80,80,.1,new Point(10,20),new Point(50,70),List.of(new Obstacle(10,23,47,70)));
        var wide=plan(run(inside,List.of(bent(1,.02,1.0)),null));
        for(var o:wide.options()) for(int i=1;i<o.bankCentreline().size()-1;i++) {
            XY c=o.bankCentreline().get(i);
            if(Math.abs(c.y()-2)<1e-8&&c.x()>4.7) {
                // 45 degree point of the bend against the keep-out corner at (4.7, 2.3).
                double k=1-Math.sqrt(.5);
                check(Math.hypot(c.x()-k-4.7,c.y()+k-2.3)>=.06-1e-6,"bend clears the inside corner");
            }
        }
        // Outer 0.6 m radius beside an inner 0.1 m radius closes the gap at 45 degrees in at least one turn direction.
        var mixed=plan(new BankRequest(geom(80,60,.1,new Point(10,10),new Point(50,40),List.of()),List.of(),
            List.of(bent(1,.02,.1),bent(1,.02,.6)),.02,true,null));
        for(var o:mixed.options()) {
            XY a=o.pipes().get(0).points().get(1),b=o.pipes().get(1).points().get(1);
            check(o.pipes().size()==2&&Math.hypot(a.x()-b.x(),a.y()-b.y())>0,"mixed radii keep both conduits");
            XY s=o.bankCentreline().getFirst(),c=o.bankCentreline().get(1),e=o.bankCentreline().getLast();
            if(o.bankCentreline().size()==3) {
                // Distance of each corner from the far end tells which conduit is on the outside.
                double da=Math.hypot(a.x()-(s.x()+e.x()-c.x()),a.y()-(s.y()+e.y()-c.y()));
                double db=Math.hypot(b.x()-(s.x()+e.x()-c.x()),b.y()-(s.y()+e.y()-c.y()));
                check(da>db,"the large radius is only accepted on the inside");
            }
        }
        reject(()->plan(run(corner,List.of(bent(1,.02,.15),bent(1,.03,null)),null)),"radius for some sizes only");
        reject(()->plan(run(corner,List.of(bent(1,.02,.15)),new RunPlan(List.of(),3.0,null,null,null,null))),"partial heights");
        reject(()->plan(run(corner,List.of(bent(1,.02,.15)),new RunPlan(List.of(),3.0,2.9,3.0,null,null))),"drop shorter than radius");
        reject(()->plan(run(corner,List.of(bent(1,.02,.15)),limits(45.0,null))),"bend limit below one bend");
        reject(()->plan(run(corner,List.of(bent(1,.02,.15)),limits(null,Double.NaN))),"non-finite limit");
        reject(()->plan(run(corner,List.of(bent(1,.02,.15)),new RunPlan(List.of(new Point(10,10)),null,null,null,null,null))),"pass-through on the start");
        // Random rooms: every option must hold its clearances, and limits must hold whenever a status says so.
        var random=new java.util.Random(7);int found=0;
        for(int n=0;n<150;n++) {
            var obstacles=new ArrayList<Obstacle>();
            for(int k=0;k<6;k++) {int x=random.nextInt(60),y=random.nextInt(50);obstacles.add(new Obstacle(x,y,x+1+random.nextInt(18),y+1+random.nextInt(9)));}
            var g=geom(80,60,.1,new Point(5+random.nextInt(10),5+random.nextInt(50)),new Point(65+random.nextInt(10),5+random.nextInt(50)),obstacles);
            RevitRouteDraftPlanner.Result result;
            try {result=plan(run(g,List.of(bent(3,.0234,.12),bent(1,.0295,.15)),new RunPlan(List.of(),3.0,1.2,.5,360.0,8.0)));}
            catch(IllegalArgumentException blockedEnd) {continue;}
            clear(result,g,.02);
            for(var o:result.options()) {
                found++;
                double sum=o.run().sections().stream().mapToDouble(PullSection::lengthM).sum();
                close(sum,o.run().longestConduitM(),"sections cover the run");
                if(o.run().pullStatus().equals("WITHIN_ENTERED_LIMITS"))
                    check(o.run().sections().stream().allMatch(s->s.bendDegrees()<=360&&s.lengthM()<=8+1e-7),"limits hold in every section");
                check(o.run().sections().stream().mapToInt(PullSection::bends).sum()==o.run().bendsPerConduit(),"no bend lost at a pull point");
            }
        }
        check(found>60,"random rooms exercise real routes, found "+found);
    }
    static RevitRouteDraftPlanner.Result verify() {
        checks=0;
        var straight=plan(new BankRequest(geom(100,60,.1,new Point(10,30),new Point(70,30),List.of()),
            List.of(),List.of(spec("A",2,.02),spec("B",1,.04)),.02,true));
        check(straight.options().size()==1,"straight route");
        close(straight.bankWidthM(),.12,"mixed outside diameters plus edge gaps");
        var o=straight.options().getFirst();
        check(o.pipes().size()==3,"three actual centreline paths");
        close(o.pipes().get(1).offsetM()-o.pipes().get(0).offsetM(),.04,"same OD centre spacing");
        close(o.pipes().get(2).offsetM()-o.pipes().get(1).offsetM(),.05,"mixed OD centre spacing");
        close(o.takeoff().totalCentrelineM(),18,"aggregate length");
        check(o.takeoff().straightStockPieces()==6,"stock sticks");
        check(o.takeoff().straightCouplings()==3,"straight couplings");
        check(o.takeoff().bySize().size()==2,"grouped mixed-size schedule");
        check(o.takeoff().bySize().getFirst().conduitCount()==2,"first group count");
        close(o.takeoff().bySize().getFirst().totalCentrelineM(),12,"first group length");
        check(o.takeoff().bySize().getLast().straightStockPieces()==2,"second group pieces");
        for(var p:o.pipes()) {
            close(p.centrelineM(),6,"straight individual length");
            var supports=p.supportPositions();
            close(supports.getFirst().position().x()-p.points().getFirst().x(),.3,"first end support");
            close(p.points().getLast().x()-supports.getLast().position().x(),.3,"last end support");
            for(int i=1;i<supports.size();i++)
                check(supports.get(i).position().x()-supports.get(i-1).position().x()<=1.5+1e-8,"max support spacing");
        }
        check(o.takeoff().individualSupportClamps()==o.pipes().stream().mapToInt(p->p.supportPositions().size()).sum(),"clamp sum");
        check(o.draft().units().equals("m"),"Revit contract units");
        check(o.draft().lines().stream().filter(l->l.role().equals("route")).count()==3,"three individual Revit lines");
        var blocked=plan(new BankRequest(geom(60,60,.1,new Point(10,30),new Point(50,30),List.of()),
            List.of(wall(30,0,30,60)),List.of(spec("A",1,.02)),.02,true));
        check(blocked.options().isEmpty(),"solid wall does not create fallback");
        var boundary=plan(new BankRequest(geom(60,60,.1,new Point(10,0),new Point(50,0),List.of()),
            List.of(),List.of(spec("A",2,.02)),.02,true));
        check(boundary.options().isEmpty(),"out-of-bound pipe envelope rejected");
        reject(()->plan(new BankRequest(geom(60,60,.1,new Point(10,20),new Point(50,20),List.of()),
            List.of(),List.of(spec("A",1,.02)),.02,false)),"requires confirmed dimensions");
        reject(()->plan(new BankRequest(geom(60,60,.1,new Point(10,20),new Point(50,20),List.of()),
            List.of(wall(1,1,3,4)),List.of(spec("A",1,.02)),.02,true)),"diagonal walls rejected");
        reject(()->plan(new BankRequest(geom(60,60,.1,new Point(10,20),new Point(50,20),List.of()),
            List.of(),List.of(spec("A",25,.02)),.02,true)),"pipe count bound");
        var wide=plan(new BankRequest(geom(80,60,.1,new Point(10,30),new Point(70,30),List.of()),
            List.of(wall(40,0,40,28),wall(40,32,40,60)),List.of(spec("A",10,.03)),.02,true));
        check(wide.options().isEmpty(),"bank too wide for opening rejected");
        var corridor=plan(hallway());
        check(!corridor.options().isEmpty(),"10-conduit hallway must route");
        var h=corridor.options().getFirst();
        check(h.pipes().size()==10,"10 conduits");
        check(h.bankCentreline().size()>=4,"hallway route turns through the openings");
        check(h.draft().lines().stream().filter(l->l.role().equals("route")).count()>=30,"individual corridor segments");
        for(Pipe p:h.pipes()) {
            for(int i=1;i<p.points().size();i++) {
                XY a=p.points().get(i-1),b=p.points().get(i);
                check(Math.abs(a.x()-b.x())<1e-8||Math.abs(a.y()-b.y())<1e-8,"orthogonal route");
                // Any horizontal route crossing the HVAC x-range must be below/above it with clearance.
                if(Math.abs(a.y()-b.y())<1e-8&&Math.min(a.x(),b.x())<9&&Math.max(a.x(),b.x())>7)
                    check(a.y()<=5.5-.05-p.outsideDiameterM()/2+1e-8 ||
                          a.y()>=5.9+.05+p.outsideDiameterM()/2-1e-8,"HVAC clearance");
            }
        }
        var changed=hallway();
        // A small mark in the actual chosen horizontal route invalidates the old path;
        // another path can be found in a wider simple layout.
        var open=plan(new BankRequest(geom(80,80,.1,new Point(10,40),new Point(70,40),List.of()),List.of(),
            List.of(spec("A",2,.02)),.02,true));
        var replan=plan(new BankRequest(geom(80,80,.1,new Point(10,40),new Point(70,40),
            List.of(new Obstacle(35,39,45,41))),List.of(),List.of(spec("A",2,.02)),.02,true));
        check(!open.options().isEmpty()&&!replan.options().isEmpty(),"small conflict leaves alternate route");
        check(!replan.options().getFirst().bankCentreline().equals(open.options().getFirst().bankCentreline()),"conflict changes path");
        check(replan.options().getFirst().takeoff().totalCentrelineM()>open.options().getFirst().takeoff().totalCentrelineM(),"reroute adjusts material");
        List<Obstacle> newKeepouts=new ArrayList<>(changed.geometry().obstacles());
        newKeepouts.add(new Obstacle(80,40,80,60)); // Newly marked obstruction closes corridor.
        Request g=changed.geometry();
        var closed=plan(new BankRequest(new Request(g.columns(),g.rows(),g.stepM(),g.start(),g.end(),
            newKeepouts,g.clearanceM(),g.racewayWidthM(),g.kind()),changed.walls(),changed.conduits(),changed.edgeGapM(),true));
        check(closed.options().isEmpty(),"new crossing conflict invalidates previous route");
        verifyWalkdown();
        verifyRuns();
        System.out.printf(Locale.ROOT,"PASS: %d assertions; hallway %d conduits, %.3f m bank, %.2f m total, %d pieces, %d straight couplings, %d clamps%n",
            checks,h.pipes().size(),corridor.bankWidthM(),h.takeoff().totalCentrelineM(),
            h.takeoff().straightStockPieces(),h.takeoff().straightCouplings(),h.takeoff().individualSupportClamps());
        return corridor;
    }
    // Serialize only the bounded, validated Revit draft shape; runtime can also use Jackson records.
    private static String vector(List<Double> a) {
        return "["+Double.toString(a.get(0))+","+Double.toString(a.get(1))+"]";
    }
    private static String quote(String s) {return "\""+s.replace("\\","\\\\").replace("\"","\\\"")+"\"";}
    public static String json(Draft draft) {
        var lines=new ArrayList<String>();
        for(Line x:draft.lines())lines.add("{\"a\":"+vector(x.a())+",\"b\":"+vector(x.b())+",\"role\":"+quote(x.role())+"}");
        var labels=new ArrayList<String>();
        for(Label x:draft.labels())labels.add("{\"at\":"+vector(x.at())+",\"text\":"+quote(x.text())+"}");
        return "{\"units\":\"m\",\"lines\":["+String.join(",",lines)+"],\"labels\":["+String.join(",",labels)+"]}\n";
    }
    // Dependency-free serialization for synthetic browser contract QA only.
    private static String fixtureJson(Object v) throws ReflectiveOperationException {
        if(v==null)return "null";
        if(v instanceof String s)return quote(s);
        if(v instanceof Number||v instanceof Boolean)return v.toString();
        if(v instanceof List<?> list){
            var parts=new ArrayList<String>();for(Object item:list)parts.add(fixtureJson(item));
            return "["+String.join(",",parts)+"]";
        }
        if(v.getClass().isRecord()){
            var parts=new ArrayList<String>();for(var c:v.getClass().getRecordComponents())
                parts.add(quote(c.getName())+":"+fixtureJson(c.getAccessor().invoke(v)));
            return "{"+String.join(",",parts)+"}";
        }
        throw new IllegalArgumentException("Unsupported fixture type "+v.getClass());
    }
    public static void main(String[] args) throws Exception {
        var result=verify();
        if(args.length==2 && args[0].equals("--native-example")) {
            var option=result.options().getFirst();
            var pipes=new ArrayList<String>();
            for(Pipe p:option.pipes()) {
                // Explicit trial nominal values, NOT a transformation from actual outside diameter.
                double nominal=p.number()<=6 ? 19.05 : 25.4;
                String points=p.points().stream().map(x->vector(List.of(x.x(),x.y())))
                    .collect(java.util.stream.Collectors.joining(","));
                pipes.add("{\"number\":"+p.number()+",\"label\":"+quote(p.label())+
                    ",\"nominalDiameterMm\":"+nominal+",\"points\":["+points+"]}");
            }
            String draft=json(option.draft()).strip();
            Files.writeString(Path.of(args[1]),draft.substring(0,draft.length()-1)+
                ",\"nativeModel\":{\"schemaVersion\":1,\"syntheticOnly\":true,\"requireElbows\":false,\"elevationM\":2.7,\"pipes\":["+
                String.join(",",pipes)+"]}}\n");
            return;
        }
        if(args.length==2 && args[0].equals("--walkdown-example")) {
            Files.writeString(Path.of(args[1]),fixtureJson(walkdownExample()));
            return;
        }
        if(args.length==2 && args[0].equals("--run-example")) {
            Files.writeString(Path.of(args[1]),fixtureJson(runExample()));
            return;
        }
        if(args.length>=1)Files.writeString(Path.of(args[0]),json(result.options().getFirst().draft()));
        if(args.length==2)Files.writeString(Path.of(args[1]),fixtureJson(result));
    }
}
