package com.example.remoteportal.service;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.PriorityQueue;
import static com.example.remoteportal.service.InstallationRoutePlanner.*;

/**
 * Orthogonal grid search for a whole conduit bank. Unlike the single-raceway search it keeps the
 * bank inside the room, never turns before a minimum straight length and visits pass-through points.
 * Geometry only: every candidate is still checked pipe by pipe before it is offered.
 */
final class BankRouteSearch {
    private BankRouteSearch() {}
    private static final int[] DX={1,0,-1,0}, DY={0,1,0,-1};
    private static final double EPS=1e-7;

    /** Minimum straight lengths in metres: first leg, legs between two bends, last leg. */
    record Legs(double first,double between,double last) {}

    private record State(int key,long cost) {}

    static List<Point> find(Request r,double envelopeM,Legs legs,List<Point> via,long turnPenalty) {
        int w=r.columns(),h=r.rows(),stride=h+1,cells=(w+1)*stride,layers=via.size()+1;
        boolean[] blocked=blocked(r,envelopeM);
        if (blocked[r.start().x()*stride+r.start().y()] || blocked[r.end().x()*stride+r.end().y()]) return null;
        for (Point p:via) if (blocked[p.x()*stride+p.y()]) return null;
        int[][] free=freeRun(blocked,w,h);
        int first=cells(legs.first,r.stepM()),between=cells(legs.between,r.stepM()),last=cells(legs.last,r.stepM());
        // Key: layer (pass-through points reached), cell, then travel direction.
        long[] dist=new long[layers*cells*4];Arrays.fill(dist,Long.MAX_VALUE);
        int[] prev=new int[dist.length];Arrays.fill(prev,-1);
        PriorityQueue<State> queue=new PriorityQueue<>((a,b)->a.cost!=b.cost?Long.compare(a.cost,b.cost):Integer.compare(a.key,b.key));
        int origin=r.start().x()*stride+r.start().y();
        for (int d=0;d<4;d++) relax(r,via,free,dist,prev,queue,-1,0,0,origin,d,first,0);
        int goal=-1;
        while (!queue.isEmpty()) {
            State s=queue.poll();
            if (s.cost!=dist[s.key]) continue;
            int d=s.key%4,cell=s.key/4%cells,layer=s.key/4/cells;
            int x=cell/stride,y=cell%stride;
            if (layer==layers-1 && x==r.end().x() && y==r.end().y()) {goal=s.key;break;}
            relax(r,via,free,dist,prev,queue,s.key,s.cost,layer,cell,d,1,0);
            for (int turn=1;turn<4;turn+=2) {
                int next=(d+turn)%4;
                relax(r,via,free,dist,prev,queue,s.key,s.cost,layer,cell,next,between,turnPenalty);
                // The last leg needs only one bend allowance, so it may stop short of "between".
                int k=(r.end().x()-x)*DX[next]+(r.end().y()-y)*DY[next];
                boolean aligned=x+DX[next]*k==r.end().x() && y+DY[next]*k==r.end().y();
                if (aligned && k>=last && k<between)
                    relax(r,via,free,dist,prev,queue,s.key,s.cost,layer,cell,next,k,turnPenalty);
            }
        }
        if (goal<0) return null;
        List<Point> raw=new ArrayList<>();
        for (int k=goal;k>=0;k=prev[k]) {int cell=k/4%cells;raw.add(new Point(cell/stride,cell%stride));}
        raw.add(r.start());
        Collections.reverse(raw);
        List<Point> points=new ArrayList<>();points.add(raw.getFirst());
        for (int i=1;i<raw.size()-1;i++) {
            Point a=raw.get(i-1),b=raw.get(i),c=raw.get(i+1);
            if (Integer.signum(b.x()-a.x())!=Integer.signum(c.x()-b.x()) ||
                Integer.signum(b.y()-a.y())!=Integer.signum(c.y()-b.y())) points.add(b);
        }
        points.add(raw.getLast());
        return List.copyOf(points);
    }

    private static void relax(Request r,List<Point> via,int[][] free,long[] dist,int[] prev,PriorityQueue<State> queue,
            int from,long cost,int layer,int cell,int d,int length,long penalty) {
        if (free[d][cell]<length) return;
        int stride=r.rows()+1,x=cell/stride,y=cell%stride;
        // Pass-through points count in the order they were marked.
        int along=0;
        while (layer<via.size()) {
            Point p=via.get(layer);
            int k=(p.x()-x)*DX[d]+(p.y()-y)*DY[d];
            if (k<along || k>length || x+DX[d]*k!=p.x() || y+DY[d]*k!=p.y()) break;
            along=k;layer++;
        }
        int target=(x+DX[d]*length)*stride+y+DY[d]*length;
        int key=(layer*(r.columns()+1)*stride+target)*4+d;
        long next=cost+length+penalty;
        if (next<dist[key]) {dist[key]=next;prev[key]=from;queue.add(new State(key,next));}
    }

    private static int cells(double metres,double step) {return Math.max(1,(int)Math.ceil(metres/step-EPS));}

    /** Exact straight-line distance from every grid point to the room edge and each restriction. */
    private static boolean[] blocked(Request r,double envelope) {
        int w=r.columns(),h=r.rows();double s=r.stepM();
        boolean[] out=new boolean[(w+1)*(h+1)];
        for (int x=0;x<=w;x++) for (int y=0;y<=h;y++)
            if (Math.min(Math.min(x,w-x),Math.min(y,h-y))*s<envelope-EPS) out[x*(h+1)+y]=true;
        for (Obstacle o:r.obstacles()) {
            int x1=Math.min(o.x1(),o.x2()),x2=Math.max(o.x1(),o.x2()),y1=Math.min(o.y1(),o.y2()),y2=Math.max(o.y1(),o.y2());
            int pad=cells(envelope,s);
            for (int x=Math.max(0,x1-pad);x<=Math.min(w,x2+pad);x++) for (int y=Math.max(0,y1-pad);y<=Math.min(h,y2+pad);y++) {
                double dx=Math.max(0,Math.max(x1-x,x-x2))*s,dy=Math.max(0,Math.max(y1-y,y-y2))*s;
                if (Math.hypot(dx,dy)<envelope-EPS) out[x*(h+1)+y]=true;
            }
        }
        return out;
    }

    /** Free cells ahead of each grid point in each direction. */
    private static int[][] freeRun(boolean[] blocked,int w,int h) {
        int[][] free=new int[4][blocked.length];
        for (int d=0;d<4;d++) for (int i=0;i<=w;i++) for (int j=0;j<=h;j++) {
            int x=d==0?w-i:i,y=d==1?h-j:j,nx=x+DX[d],ny=y+DY[d];
            if (nx<0||ny<0||nx>w||ny>h||blocked[nx*(h+1)+ny]) continue;
            free[d][x*(h+1)+y]=free[d][nx*(h+1)+ny]+1;
        }
        return free;
    }
}
