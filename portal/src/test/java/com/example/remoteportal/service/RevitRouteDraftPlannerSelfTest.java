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
        if(args.length==2 && args[0].equals("--walkdown-example")) {
            Files.writeString(Path.of(args[1]),fixtureJson(walkdownExample()));
            return;
        }
        if(args.length>=1)Files.writeString(Path.of(args[0]),json(result.options().getFirst().draft()));
        if(args.length==2)Files.writeString(Path.of(args[1]),fixtureJson(result));
    }
}
