package com.example.remoteportal.web;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ProjectCalculationRecordTest {
 @Test void rejectsForeignProjectAndMutableOrFalselyCertifiedRecords() {
  var db=mock(JdbcTemplate.class);
  var mapper=new ObjectMapper();
  var endpoint=new AccountSyncResource(db,mapper);
  var data=mapper.createObjectNode().put("kind","projectCalculation").put("schemaVersion",1)
    .put("id","calc-1").put("projectId","p-1").put("createdBy","worker")
    .put("page","/guided-calculators.html").put("rawResult","Primary current = 72.17 A").put("codeComplianceVerified",false);
  data.putObject("inputs").put("kva",75);
  java.util.function.BiFunction<Long,Boolean,AccountSyncResource.BatchRequest> batch=(rev,deleted)->new AccountSyncResource.BatchRequest(List.of(new AccountSyncResource.SyncItem("calc-1",rev,data,deleted)));
  assertThrows(ResponseStatusException.class,()->endpoint.push("calculationRecords",batch.apply(1L,false),()->"worker"));
  assertThrows(ResponseStatusException.class,()->endpoint.push("calculationRecords",batch.apply(0L,true),()->"worker"));
  assertThrows(ResponseStatusException.class,()->endpoint.push("calculationRecords",batch.apply(0L,false),()->"other"));
  data.put("codeComplianceVerified",true);
  assertThrows(ResponseStatusException.class,()->endpoint.push("calculationRecords",batch.apply(0L,false),()->"worker"));
  verifyNoInteractions(db);
  data.put("codeComplianceVerified",false);
  when(db.queryForObject(anyString(),eq(Integer.class),eq("worker"),eq("p-1"))).thenReturn(0);
  assertThrows(ResponseStatusException.class,()->endpoint.push("calculationRecords",batch.apply(0L,false),()->"worker"));
  verify(db).queryForObject(anyString(),eq(Integer.class),eq("worker"),eq("p-1"));
  verifyNoMoreInteractions(db);
 }
}
