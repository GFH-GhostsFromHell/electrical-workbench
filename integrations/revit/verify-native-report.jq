# Check the actual synthetic committed straight lengths and fitting adjacency;
# no inference of arc lengths, bend radii or electrical approval.
def near($a;$b): (($a-$b)|fabs)<0.001;
def dist($a;$b): (((($a[0]-$b[0])*($a[0]-$b[0]))+(($a[1]-$b[1])*($a[1]-$b[1])))|sqrt);
. as $r | $fixture[0].nativeModel as $f
| select($f.requireElbows==$r.requireElbows and $r.schemaVersion==1 and $r.conceptOnly==true and $r.syntheticOnly==true and $r.source=="Revit committed native elements")
| select(($r.pipes|length)==($f.pipes|length) and $r.pipeCount==($f.pipes|length))
| select(all(range(0;($f.pipes|length)); . as $i | $f.pipes[$i] as $p | $r.pipes[$i] as $q |
    $q.number==$p.number and $q.label==$p.label and ($q.segments|length)==(($p.points|length)-1)
    and ($q.elbows|length)==(if $f.requireElbows then (($p.points|length)-2) else 0 end)
    and $q.openCorners==(if $f.requireElbows then 0 else (($p.points|length)-2) end)
    and (if $f.requireElbows then $q.openConnectorEnds==2 else true end)
    and near($q.straightLengthM;([$q.segments[].lengthM]|add))
    and all(range(0;($q.segments|length)); . as $j | $q.segments[$j] as $s |
      $s.elementId>0 and (($s.nominalDiameterMm-$p.nominalDiameterMm)|fabs)<=0.1 and $s.lengthM>0
      and (if $f.requireElbows then $s.lengthM<=dist($p.points[$j];$p.points[$j+1])+.001
          else near($s.lengthM;dist($p.points[$j];$p.points[$j+1])) end))
    and all(range(0;($q.elbows|length)); . as $j | $q.elbows[$j] as $e |
      $e.elementId>0 and ($e.familyName|type)=="string" and ($e.familyName|length)>0
      and $e.connectorChordM>0 and ($e.connectedSegmentIds|sort)==([$q.segments[$j].elementId,$q.segments[$j+1].elementId]|sort))
    and (if $f.requireElbows and ($q.elbows|length)>0 then
      $q.straightLengthM < ([range(0;($p.points|length)-1) as $j | dist($p.points[$j];$p.points[$j+1])]|add)
      else true end)))
| ([.pipes[].segments[].elementId,.pipes[].elbows[].elementId]) as $ids
| select(($ids|unique|length)==($ids|length) and .segmentCount==([.pipes[].segments[]]|length)
  and .elbowCount==([.pipes[].elbows[]]|length)
  and .openCorners==([.pipes[].openCorners]|add)
  and near(.totalStraightLengthM;([.pipes[].straightLengthM]|add)))
| {pipeCount,segmentCount,elbowCount,openCorners,totalStraightLengthM,types:([.pipes[].segments[].typeName]|unique),sizesMm:([.pipes[].segments[].nominalDiameterMm]|unique),fittingFamilies:([.pipes[].elbows[].familyName]|unique)}
