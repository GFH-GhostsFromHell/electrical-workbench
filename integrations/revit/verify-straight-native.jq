# The synthetic operator fixture is straight-only at this stage.
def near($a;$b): (($a-$b)|fabs)<0.001;
def dist($a;$b): (((($a[0]-$b[0])*($a[0]-$b[0]))+(($a[1]-$b[1])*($a[1]-$b[1])))|sqrt);
. as $r | $fixture[0].nativeModel as $f
| select($f.requireElbows==false and $r.requireElbows==false and $r.schemaVersion==1 and $r.conceptOnly==true and $r.syntheticOnly==true and $r.source=="Revit committed native elements")
| select(($r.pipes|length)==($f.pipes|length) and $r.pipeCount==($f.pipes|length))
| select(all(range(0;($f.pipes|length)); . as $i | $f.pipes[$i] as $p | $r.pipes[$i] as $q |
    $q.number==$p.number and $q.label==$p.label and ($q.segments|length)==(($p.points|length)-1)
    and ($q.elbows|length)==0 and $q.openCorners==(($p.points|length)-2)
    and near($q.straightLengthM;([$q.segments[].lengthM]|add))
    and all(range(0;($q.segments|length)); . as $j | $q.segments[$j] as $s |
      $s.elementId>0 and (($s.nominalDiameterMm-$p.nominalDiameterMm)|fabs)<=0.1
      and near($s.lengthM;dist($p.points[$j];$p.points[$j+1])) and $s.lengthM>0)))
| ([.pipes[].segments[].elementId]) as $ids
| select(($ids|unique|length)==($ids|length) and .segmentCount==($ids|length) and .elbowCount==0
  and .openCorners==([.pipes[].openCorners]|add)
  and near(.totalStraightLengthM;([.pipes[].straightLengthM]|add)))
| {pipeCount,segmentCount,elbowCount,openCorners,totalStraightLengthM,types:([.pipes[].segments[].typeName]|unique),sizesMm:([.pipes[].segments[].nominalDiameterMm]|unique)}
