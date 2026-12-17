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
            if(has(s,"\\b(voltage drop|ampacity|size a circuit|circuit sizing|conductor sizing)\\b"))out.add(tool("calc-voltage","Review load, conductor, protection and installation assumptions."));
            if(has(s,"\\b(transformer|xfmr)\\b"))out.add(tool("calc-transformer","Enter the nameplate and verified design inputs."));
            if(has(s,"\\b(vfd|soft starter|motor starter|variable frequency drive)\\b"))out.add(tool("calc-drives","Compare controller choices using verified motor data."));
            if(has(s,"\\b(service capacity|panel capacity|existing service)\\b"))out.add(tool("calc-existing-service-capacity","Review actual service and measured demand information."));
            if(plan)out.add(tool("guided-workflows","Optional planning checklist. Individual calculators remain available."));
        }
        return new Recommendation(out.isEmpty()?"No confident match. Try naming a task such as box fill, bend conduit or voltage drop.":"Choose a suggested tool. Review all inputs before relying on results.",List.copyOf(out.stream().limit(4).toList()));
    }
}
