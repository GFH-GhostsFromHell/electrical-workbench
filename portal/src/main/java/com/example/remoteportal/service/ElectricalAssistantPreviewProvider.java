package com.example.remoteportal.service;

import org.springframework.stereotype.Component;
import java.util.*;
import java.util.regex.*;

/** Deterministic, zero-inference-cost preview. No external model or customer data transfer. */
@Component
public final class ElectricalAssistantPreviewProvider implements ElectricalAssistantProvider {
    private static final Pattern RISE = Pattern.compile("\\b(\\d{1,3}(?:\\.\\d{1,4})?)\\s*(?:-\\s*)?(inches|inch|in\\b|millimeters|millimetres|millimeter|millimetre|mm\\b|\")\\s*(?:-\\s*)?(?:box\\s+)?offset\\b");
    // Complete, explicit distinct groups only; never interpret partial counts or infer insulation/area.
    private static final Pattern BOX_GROUP=Pattern.compile("^(?:check |calculate |size )?box fill (?:with|for) (.+?)\\.?$");
    private static final Pattern FILL_GROUP=Pattern.compile("^(?:check |calculate )?(?:conduit|raceway) fill (?:with|for) (.+?) in (1/2|3/4|1|2)\\s*(?:-\\s*)?(?:inches|inch|in)\\s+emt\\.?$");
    private static final Pattern WIRE_GROUP=Pattern.compile("^(\\d{1,3})\\s+(?:#\\s*(6|8|10|12|14)|(6|8|10|12|14)\\s*awg)\\s+(?:wires?|conductors?)$");
    private static List<WireGroup> groups(String text,int maxTotal){
        String[] parts=text.split("(?:\\s*,\\s*(?:and\\s+)?|\\s+and\\s+)",-1);
        if(parts.length<1||parts.length>5)return null;
        List<WireGroup> out=new ArrayList<>();Set<Integer> sizes=new HashSet<>();int total=0;
        for(String part:parts){
            Matcher m=WIRE_GROUP.matcher(part.trim());if(!m.matches())return null;
            int count=Integer.parseInt(m.group(1)),awg=Integer.parseInt(m.group(2)!=null?m.group(2):m.group(3));
            if(count<1||!sizes.add(awg)||(total+=count)>maxTotal)return null;
            out.add(new WireGroup(count,awg));
        }
        return List.copyOf(out);
    }
    private static BoxDraft boxDraft(String s){
        Matcher m=BOX_GROUP.matcher(s);if(!m.matches())return null;
        var g=groups(m.group(1),999);return g==null?null:new BoxDraft(g);
    }
    private static FillDraft fillDraft(String s){
        Matcher m=FILL_GROUP.matcher(s);if(!m.matches())return null;
        int trade=switch(m.group(2)){case "1/2"->16;case "3/4"->21;case "1"->27;case "2"->53;default->0;};
        var g=groups(m.group(1),200);return g!=null&&trade>0?new FillDraft(g,trade):null;
    }
    private static final String DEC="(\\d{1,6}(?:\\.\\d{1,3})?)";
    private static final Pattern CIRCUIT=Pattern.compile("^(?:size a circuit|circuit sizing|voltage drop) (?:for |with )?"+DEC+"\\s*v[, ]+([13])\\s*-?\\s*phase[, ]+"+DEC+"\\s*a[, ]+"+DEC+"\\s*(m|ft|feet)\\s+one[- ]way\\.?$");
    private static final Pattern TRANSFORMER=Pattern.compile("^(?:size a |size |calculate )?"+DEC+"\\s*kva\\s+([13])\\s*-?\\s*phase\\s+transformer[, ]+"+DEC+"\\s*v\\s*(?:to|/)\\s*"+DEC+"\\s*v\\.?$");
    private static boolean positive(double n,double max){return Double.isFinite(n)&&n>0&&n<=max;}
    private static CircuitDraft circuitDraft(String s){
        Matcher m=CIRCUIT.matcher(s);if(!m.matches())return null;
        double volts=Double.parseDouble(m.group(1)),load=Double.parseDouble(m.group(3)),length=Double.parseDouble(m.group(4))*(m.group(5).equals("m")?1:0.3048);
        return positive(volts,1000)&&positive(load,10000)&&positive(length,10000)?new CircuitDraft(volts,load,Integer.parseInt(m.group(2)),length):null;
    }
    private static TransformerDraft transformerDraft(String s){
        Matcher m=TRANSFORMER.matcher(s);if(!m.matches())return null;
        double kva=Double.parseDouble(m.group(1)),pv=Double.parseDouble(m.group(3)),sv=Double.parseDouble(m.group(4));
        return positive(kva,100000)&&positive(pv,50000)&&positive(sv,50000)?new TransformerDraft(kva,pv,sv,Integer.parseInt(m.group(2))):null;
    }
    // Exact induction nameplate only; motor voltage is not the incoming supply voltage.
    private static final Pattern MOTOR=Pattern.compile("^(?:motor starter|vfd|soft starter) for (?:a )?3\\s*-?\\s*phase ac induction motor[, ]+"+DEC+"\\s*v\\s+nameplate[, ]+"+DEC+"\\s*a\\s+fla(?:[, ]+"+DEC+"\\s*hp)?\\.?$");
    private static MotorDraft motorDraft(String s){
        Matcher m=MOTOR.matcher(s);if(!m.matches())return null;
        double v=Double.parseDouble(m.group(1)),a=Double.parseDouble(m.group(2));
        Double hp=m.group(3)==null?null:Double.valueOf(m.group(3));
        return positive(v,1000)&&positive(a,10000)&&(hp==null||positive(hp,100000))?new MotorDraft("ac_induction_3",v,a,hp):null;
    }
    // Example: straight pull box: left R1 C1 53 mm trade; right R1 C1 53 mm trade.
    private static final Pattern PULL=Pattern.compile("^(straight|angle|u|back-wall) pull box:\\s*(.+?)\\.?$");
    private static final Pattern ENTRY=Pattern.compile("^(left|right|top|bottom|back)\\s+r(\\d{1,2})\\s+c(\\d{1,2})\\s+(\\d{1,3})\\s*mm\\s+trade$");
    private static final Pattern CONDUCTOR_OD=Pattern.compile("^conductor od "+DEC+"\\s*mm$");
    private static PullBoxDraft pullBoxDraft(String s){
        Matcher m=PULL.matcher(s);if(!m.matches())return null;
        String mode=m.group(1).equals("back-wall")?"back":m.group(1);
        String[] parts=m.group(2).split("\\s*;\\s*",-1);
        if(parts.length<1||parts.length>2)return null;
        List<PullEntry> entries=new ArrayList<>();Double od=null;
        for(String part:parts){
            Matcher entry=ENTRY.matcher(part);
            if(entry.matches()){
                String wall=entry.group(1);
                entries.add(new PullEntry(wall.substring(0,1).toUpperCase(Locale.ROOT)+wall.substring(1),Integer.parseInt(entry.group(2)),Integer.parseInt(entry.group(3)),Integer.parseInt(entry.group(4))));
            }else{
                Matcher diameter=CONDUCTOR_OD.matcher(part);
                if(!"back".equals(mode)||od!=null||!diameter.matches())return null;
                od=Double.valueOf(diameter.group(1));
            }
        }
        var d=new PullBoxDraft(mode,List.copyOf(entries),od);
        return ElectricalAssistantProvider.validPullBoxDraft(d)?d:null;
    }
    private static boolean has(String s,String regex){ return Pattern.compile(regex).matcher(s).find(); }
    private static Suggestion tool(String id,String reason){return new Suggestion(id,reason,null);}
    @Override public Recommendation recommend(String request){
        if(request==null||request.isBlank()||request.length()>600)throw new IllegalArgumentException("Enter a task of 1–600 characters.");
        String s=request.toLowerCase(Locale.ROOT).replace('″','"').replace('’','\'').trim();
        List<Suggestion> out=new ArrayList<>();
        boolean boxOffset=has(s,"\\bbox\\s+offset\\b");
        boolean bend=boxOffset||has(s,"\\b(bend(?:ing|s)?|offset|saddle|stub.up|bend marks)\\b");
        boolean plan=has(s,"\\b(plan|complete|whole)\\b.*\\b(installation|conduit run|cable pull|job)\\b");
        boolean onlyBend=bend&&has(s,"\\b(just|only|not siz(?:e|ing)|no fill|without sizing)\\b");
        if(bend){
            Draft draft=null;
            if(boxOffset){
                Matcher m=RISE.matcher(s);
                if(m.find()&&!has(s.substring(0,m.start()),"(?:[-/]|\\bto)\\s*$")){
                    double rise=Double.parseDouble(m.group(1));
                    String unit=m.group(2).startsWith("m")?"mm":"in";
                    if(rise>0&&rise<=(unit.equals("mm")?3048:120))draft=new Draft("box-offset",rise,unit);
                }
            }
            out.add(new Suggestion("conduit-marks","Open the existing bender and review actual measurements, angle and shoe calibration.",draft));
        }
        if(!onlyBend){
            if(has(s,"\\b(box fill|junction box|device box|hickeys?|fixture studs?)\\b")&&!boxOffset)out.add(new Suggestion("calc-box-fill","Review countable conductors, fittings and marked box volume.",null,boxDraft(s)));
            if(has(s,"\\b(conduit fill|raceway fill|fill percentage|conduit siz(?:e|ing))\\b"))out.add(new Suggestion("calc-conduit-fill","Check conductor outside areas and raceway data.",null,null,fillDraft(s)));
            if(has(s,"\\b(pull box|pull.box|angle pull|straight pull)\\b"))out.add(new Suggestion("pull-box","Review the actual entry walls, trade sizes, arrangement and conductor routing.",null,null,null,null,null,null,pullBoxDraft(s)));
            if(has(s,"\\b(voltage drop|ampacity|size a circuit|circuit sizing|conductor sizing)\\b"))out.add(new Suggestion("calc-voltage","Review load, conductor, protection and installation assumptions.",null,null,null,circuitDraft(s),null));
            if(has(s,"\\b(transformer|xfmr)\\b"))out.add(new Suggestion("calc-transformer","Enter the nameplate and verified design inputs.",null,null,null,null,transformerDraft(s)));
            if(has(s,"\\b(vfd|soft starter|motor starter|variable frequency drive)\\b"))out.add(new Suggestion("calc-drives","Compare controller choices using verified motor data.",null,null,null,null,null,motorDraft(s)));
            if(has(s,"\\b(service capacity|panel capacity|existing service)\\b"))out.add(tool("calc-existing-service-capacity","Review actual service and measured demand information."));
            if(plan)out.add(tool("guided-workflows","Optional planning checklist. Individual calculators remain available."));
        }
        return new Recommendation(out.isEmpty()?"No confident match. Try naming a task such as box fill, bend conduit or voltage drop.":"Choose a suggested tool. Review all inputs before relying on results.",List.copyOf(out.stream().limit(4).toList()));
    }
}
