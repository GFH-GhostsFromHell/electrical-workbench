package com.example.remoteportal.service;

import org.junit.jupiter.api.Test;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
import static com.example.remoteportal.service.InstallationRoutePlanner.*;

class InstallationRoutePlannerTest {
  private Request req(Point start,Point end,List<Obstacle> obstacles){
    return new Request(20,20,.25,start,end,obstacles,.2,.05,"CONDUIT");
  }
  @Test void straightRoute(){
    var r=plan(req(new Point(1,1),new Point(9,1),List.of()));
    assertEquals(1,r.routes().size());
    assertEquals(2.0,r.routes().getFirst().centerlineM(),1e-9);
    assertEquals(0,r.routes().getFirst().corners());
    assertEquals(List.of(new Point(1,1),new Point(9,1)),r.routes().getFirst().points());
  }
  @Test void detourRespectsInflatedObstacle(){
    var r=plan(req(new Point(2,10),new Point(18,10),List.of(new Obstacle(8,8,12,12))));
    assertFalse(r.routes().isEmpty());
    for(var route:r.routes()){
      assertEquals(new Point(2,10),route.points().getFirst());
      assertEquals(new Point(18,10),route.points().getLast());
      assertTrue(route.centerlineM()>4);
      for(int i=1;i<route.points().size();i++){
        Point a=route.points().get(i-1),b=route.points().get(i);
        assertTrue(a.x()==b.x()||a.y()==b.y());
        for(int x=Math.min(a.x(),b.x());x<=Math.max(a.x(),b.x());x++)
          for(int y=Math.min(a.y(),b.y());y<=Math.max(a.y(),b.y());y++)
            assertFalse(x>=7&&x<=13&&y>=7&&y<=13,"clearance collision at "+x+","+y);
      }
    }
  }
  @Test void impossibleRouteDoesNotProduceUnsafeFallback(){
    assertTrue(plan(req(new Point(2,10),new Point(18,10),List.of(new Obstacle(10,0,10,20)))).routes().isEmpty());
  }
  @Test void rejectsEndpointInsideClearance(){
    assertThrows(IllegalArgumentException.class,()->plan(req(new Point(7,10),new Point(18,10),List.of(new Obstacle(8,8,12,12)))));
  }
  @Test void rejectsOversizedGridAndBadKind(){
    assertThrows(IllegalArgumentException.class,()->plan(new Request(161,20,.25,new Point(1,1),new Point(2,2),List.of(),.2,.05,"TRAY")));
    assertThrows(IllegalArgumentException.class,()->plan(new Request(20,20,.25,new Point(1,1),new Point(2,2),List.of(),.2,.05,"unknown")));
  }
  @Test void widerTrayRequiresMoreClearance(){
    var small=plan(req(new Point(2,10),new Point(18,10),List.of(new Obstacle(8,8,12,12))));
    var tray=plan(new Request(20,20,.25,new Point(2,10),new Point(18,10),List.of(new Obstacle(8,8,12,12)),.2,.6,"TRAY"));
    assertTrue(tray.routes().getFirst().centerlineM()>small.routes().getFirst().centerlineM());
  }
}
