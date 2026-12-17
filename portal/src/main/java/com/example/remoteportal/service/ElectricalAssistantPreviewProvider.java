package com.example.remoteportal.service;

import org.springframework.stereotype.Component;
import java.util.*;
import java.util.regex.*;

/** Deterministic, zero-inference-cost preview. No external model or customer data transfer. */
@Component
public final class ElectricalAssistantPreviewProvider implements ElectricalAssistantProvider {
    private static final Pattern RISE = Pattern.compile("\\b(\\d{1,3}(?:\\.\\d{1,4})?)\\s*(?:-\\s*)?(inches|inch|in\\b|millimeters|millimetres|millimeter|millimetre|mm\\b|\")\\s*(?:-\\s*)?(?:box\\s+)?offset\\b");
    // Deliberately narrow: exact single group only, no guessing mixed or partial counts.
    private static final Pattern BOX_GROUP=Pattern.compile("^(?:check |calculate |size )?box fill (?:with|for) (\\d{1,3})\\s+(?:#\\s*(6|8|10|12|14)|(6|8|10|12|14)\\s*awg)\\s+(?:wires?|conductors?)\\.?$");
    private static BoxDraft boxDraft(String s){
        Matcher m=BOX_GROUP.matcher(s);
        if(!m.matches())return null;
        int count=Integer.parseInt(m.group(1));
        return count>0?new BoxDraft(count,Integer.parseInt(m.group(2)!=null?m.group(2):m.group(3))):null;
    }
    // Exact one-group EMT request; never infer insulation, raceway area or a fill percentage.
    private static final Pattern FILL_GROUP=Pattern.compile("^(?:check |calculate )?(?:conduit|raceway) fill (?:with|for) (\\d{1,3})\\s+(?:#\\s*(6|8|10|12|14)|(6|8|10|12|14)\\s*awg)\\s+(?:wires?|conductors?) in (1/2|3/4|1|2)\\s*(?:-\\s*)?(?:inches|inch|in)\\s+emt\\.?$");
    private static FillDraft fillDraft(String s){
        Matcher m=FILL_GROUP.matcher(s);
        if(!m.matches())return null;
        int count=Integer.parseInt(m.group(1));
        int trade=switch(m.group(4)){case "1/2"->16;case "3/4"->21;case "1"->27;case "2"->53;default->0;};
        return count>=1&&count<=200&&trade>0?new FillDraft(count,Integer.parseInt(m.group(2)!=null?m.group(2):m.group(3)),trade):null;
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
            if(has(s,"\\b(pull box|pull.box|angle pull|straight pull)\\b"))out.add(tool("pull-box","Enter the actual entry layout and trade sizes."));
            if(has(s,"\\b(voltage drop|ampacity|size a circuit|circuit sizing|conductor sizing)\\b"))out.add(new Suggestion("calc-voltage","Review load, conductor, protection and installation assumptions.",null,null,null,circuitDraft(s),null));
            if(has(s,"\\b(transformer|xfmr)\\b"))out.add(new Suggestion("calc-transformer","Enter the nameplate and verified design inputs.",null,null,null,null,transformerDraft(s)));
            if(has(s,"\\b(vfd|soft starter|motor starter|variable frequency drive)\\b"))out.add(new Suggestion("calc-drives","Compare controller choices using verified motor data.",null,null,null,null,null,motorDraft(s)));
            if(has(s,"\\b(service capacity|panel capacity|existing service)\\b"))out.add(tool("calc-existing-service-capacity","Review actual service and measured demand information."));
            if(plan)out.add(tool("guided-workflows","Optional planning checklist. Individual calculators remain available."));
        }
        return new Recommendation(out.isEmpty()?"No confident match. Try naming a task such as box fill, bend conduit or voltage drop.":"Choose a suggested tool. Review all inputs before relying on results.",List.copyOf(out.stream().limit(4).toList()));
    }
}
