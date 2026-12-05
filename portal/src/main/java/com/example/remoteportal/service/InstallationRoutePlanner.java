package com.example.remoteportal.service;

import java.util.*;

/** Preliminary orthogonal, single-elevation raceway routing on a confirmed measured grid.
 * Obstacles are user-entered rectangles, expanded by clearance plus half raceway width.
 * Not a code checker or fabrication model; bend radius and vertical offsets are not modelled.
 */
public final class InstallationRoutePlanner {
  private InstallationRoutePlanner(){}
  public record Point(int x,int y){}
  public record Obstacle(int x1,int y1,int x2,int y2){}
  public record Request(int columns,int rows,double stepM,Point start,Point end,
                        List<Obstacle> obstacles,double clearanceM,double racewayWidthM,String kind){}
  public record Route(String preference,List<Point> points,double centerlineM,int corners){}
  public record Result(String kind,double stepM,List<Route> routes,String notice){}
  private record Node(int x,int y,int direction,int cost){}
  private static final int[] DX={1,0,-1,0}, DY={0,1,0,-1};
  private static boolean within(Point p,int w,int h){
    return p!=null&&p.x>=0&&p.x<=w&&p.y>=0&&p.y<=h;
  }
  private static boolean finite(double n,double min,double max){
    return Double.isFinite(n)&&n>=min&&n<=max;
  }
  public static Result plan(Request r){
    if(r==null||r.columns<2||r.columns>160||r.rows<2||r.rows>160
        ||!finite(r.stepM,0.05,1)||!finite(r.clearanceM,0,5)
        ||!finite(r.racewayWidthM,0.01,2)
        ||!within(r.start,r.columns,r.rows)||!within(r.end,r.columns,r.rows)
        ||r.start.equals(r.end)||!Set.of("CONDUIT","TRAY").contains(Objects.toString(r.kind,"")))
      throw new IllegalArgumentException("Confirm room grid, distinct endpoints, raceway width and clearance.");
    List<Obstacle> obstacles=r.obstacles==null?List.of():r.obstacles;
    if(obstacles.size()>50)throw new IllegalArgumentException("At most 50 obstacles per layout.");
    int w=r.columns,h=r.rows;
    boolean[][] blocked=new boolean[w+1][h+1];
    int pad=(int)Math.ceil((r.clearanceM+r.racewayWidthM/2)/r.stepM);
    for(Obstacle o:obstacles){
      if(o==null||!within(new Point(o.x1,o.y1),w,h)||!within(new Point(o.x2,o.y2),w,h))
        throw new IllegalArgumentException("Obstacle coordinates must be inside the grid.");
      for(int x=Math.max(0,Math.min(o.x1,o.x2)-pad);x<=Math.min(w,Math.max(o.x1,o.x2)+pad);x++)
        for(int y=Math.max(0,Math.min(o.y1,o.y2)-pad);y<=Math.min(h,Math.max(o.y1,o.y2)+pad);y++)
          blocked[x][y]=true;
    }
    if(blocked[r.start.x][r.start.y]||blocked[r.end.x][r.end.y])
      throw new IllegalArgumentException("An endpoint is inside an obstacle or its clearance envelope.");
    List<Route> routes=new ArrayList<>();
    Route shortest=search(r,blocked,0,"Shortest centreline");
    if(shortest!=null)routes.add(shortest);
    Route fewer=search(r,blocked,1000000,"Fewest corners");
    if(fewer!=null&&!fewer.points.equals(shortest==null?List.of():shortest.points))routes.add(fewer);
    return new Result(r.kind,r.stepM,List.copyOf(routes),
      "Concept only: single elevation, sharp centreline corners. Confirm scale, hidden services, physical clearance, bend radii, fittings, supports, pulling limits and applicable CEC/OESC. No fabrication or code approval.");
  }

  public record PackageRequest(Request geometry,int routeIndex,boolean reviewed){}
  public record Segment(int number,Point start,Point end,double centrelineM){}
  public record WorkPackage(int schema,String status,Request geometry,Route selectedRoute,
                            List<Segment> segments,double totalCentrelineM,List<String> nextChecks,String notice){}

  /** Recalculate from the measured geometry; never trust client-supplied lengths or results. */
  public static WorkPackage workPackage(PackageRequest request){
    if(request==null||!request.reviewed)throw new IllegalArgumentException("Review the concept route before exporting.");
    Result result=plan(request.geometry);
    if(request.routeIndex<0||request.routeIndex>=result.routes.size())
      throw new IllegalArgumentException("Select a feasible route.");
    Route route=result.routes.get(request.routeIndex);
    List<Segment> segments=new ArrayList<>();
    for(int i=1;i<route.points.size();i++){
      Point a=route.points.get(i-1),b=route.points.get(i);
      segments.add(new Segment(i,a,b,(Math.abs(a.x-b.x)+Math.abs(a.y-b.y))*result.stepM));
    }
    List<String> checks=new ArrayList<>();
    checks.add("Confirm room dimensions, elevations, wall setbacks and concealed services.");
    checks.add("Confirm conductor and raceway sizing, clearances and applicable CEC/OESC.");
    if("CONDUIT".equals(result.kind)){
      checks.add("Use the existing conduit bender to calculate actual bend marks using the measured shoe.");
      checks.add("Review pull box dimensions, pull limits and actual bends.");
    }else{
      checks.add("Verify tray fittings, cable loading, bend radius, separation and manufacturer requirements.");
    }
    checks.add("Verify support positions, strut, hardware, structural loading and attachments.");
    checks.add("Complete a verified material takeoff; centreline length is not a cut list or purchase quantity.");
    return new WorkPackage(1,"CONCEPT_NOT_APPROVED",request.geometry,route,List.copyOf(segments),route.centerlineM,List.copyOf(checks),result.notice);
  }

  private static int key(int x,int y,int d,int h){return (x*(h+1)+y)*5+d;}
  private static Route search(Request r,boolean[][] blocked,int turnPenalty,String label){
    int w=r.columns,h=r.rows,n=(w+1)*(h+1)*5;
    long[] dist=new long[n];Arrays.fill(dist,Long.MAX_VALUE);
    int[] prev=new int[n];Arrays.fill(prev,-1);
    record State(int x,int y,int dir,long cost){}
    PriorityQueue<State> queue=new PriorityQueue<>(Comparator.comparingLong(State::cost).thenComparingInt(State::x).thenComparingInt(State::y).thenComparingInt(State::dir));
    int first=key(r.start.x,r.start.y,4,h);
    dist[first]=0;queue.add(new State(r.start.x,r.start.y,4,0));
    int last=-1;
    while(!queue.isEmpty()){
      State s=queue.poll();int k=key(s.x,s.y,s.dir,h);
      if(s.cost!=dist[k])continue;
      if(s.x==r.end.x&&s.y==r.end.y){last=k;break;}
      for(int d=0;d<4;d++){
        int x=s.x+DX[d],y=s.y+DY[d];
        if(x<0||x>w||y<0||y>h||blocked[x][y])continue;
        int next=key(x,y,d,h);
        long cost=s.cost+1L+(s.dir!=4&&s.dir!=d?turnPenalty:0);
        if(cost<dist[next]){dist[next]=cost;prev[next]=k;queue.add(new State(x,y,d,cost));}
      }
    }
    if(last<0)return null;
    List<Point> raw=new ArrayList<>();
    for(int k=last;k>=0;k=prev[k]){int cell=k/5;raw.add(new Point(cell/(h+1),cell%(h+1)));}
    Collections.reverse(raw);
    List<Point> points=new ArrayList<>();points.add(raw.get(0));
    for(int i=1;i<raw.size()-1;i++){
      Point a=raw.get(i-1),b=raw.get(i),c=raw.get(i+1);
      if(b.x-a.x!=c.x-b.x||b.y-a.y!=c.y-b.y)points.add(b);
    }
    points.add(raw.get(raw.size()-1));
    return new Route(label,List.copyOf(points),(raw.size()-1)*r.stepM,points.size()-2);
  }
}
