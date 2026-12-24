package com.example.remoteportal.web;

import com.example.remoteportal.service.ElectricalCalculatorService;
import com.example.remoteportal.service.ServiceCalculationService;
import com.example.remoteportal.service.WorksheetCalculatorService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import org.springframework.web.bind.annotation.PostMapping;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.TreeMap;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * The apps calculate CEC worksheets offline with static/offline-calculators.js. This test keeps the recorded
 * answers equal to the Java calculators, and offline-calculators.test.cjs keeps the JavaScript equal to the
 * same answers. After an intended change: node scripts/make-calculator-parity-cases.cjs, then run this test
 * with -DupdateCalculatorParity=true and update the JavaScript until its test passes.
 */
class OfflineCalculatorParityTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Path CASES = Path.of("src/test/resources/calculator-parity.json");

    @Test
    void recordedAnswersMatchTheServerCalculators() throws Exception {
        Map<String, Object[]> routes = new TreeMap<>();
        add(routes, "", new CalculatorResource(new ElectricalCalculatorService(), new WorksheetCalculatorService(), null));
        add(routes, "service", new ServiceCalculationResource(new ServiceCalculationService()));
        ArrayNode cases = (ArrayNode) JSON.readTree(CASES.toFile());
        boolean update = Boolean.getBoolean("updateCalculatorParity");
        TreeMap<String, Integer> seen = new TreeMap<>();
        for (JsonNode item : cases) {
            String route = item.get("route").asText();
            ObjectNode answer = answer(routes.get(route), item.get("request"));
            seen.merge(route, 1, Integer::sum);
            if (update) { ((ObjectNode) item).remove("answer"); ((ObjectNode) item).remove("error"); ((ObjectNode) item).setAll(answer); }
            else for (String key : new String[]{"answer", "error"})
                assertEquals(item.get(key), answer.get(key), route + " " + item.get("request"));
        }
        assertEquals(routes.keySet(), seen.keySet(), "Every calculator needs recorded cases");
        if (update) {
            StringBuilder out = new StringBuilder("[\n");
            for (int i = 0; i < cases.size(); i++) out.append(JSON.writeValueAsString(cases.get(i))).append(i + 1 < cases.size() ? ",\n" : "\n");
            Files.writeString(CASES, out.append("]\n"));
        }
    }

    private static void add(Map<String, Object[]> routes, String prefix, Object resource) {
        for (Method method : resource.getClass().getMethods()) {
            PostMapping mapping = method.getAnnotation(PostMapping.class);
            if (mapping == null) continue;
            String path = mapping.value()[0];
            routes.put(prefix.isEmpty() ? path.replaceFirst("^/", "") : prefix + path, new Object[]{resource, method});
        }
    }

    private static ObjectNode answer(Object[] route, JsonNode request) throws Exception {
        Method method = (Method) route[1];
        ObjectNode out = JSON.createObjectNode();
        try {
            Object result = method.invoke(route[0], JSON.treeToValue(request, method.getParameterTypes()[0]));
            // Read back from text so number types match what a client receives.
            out.set("answer", JSON.readTree(JSON.writeValueAsString(result)));
        } catch (InvocationTargetException e) {
            if (!(e.getCause() instanceof IllegalArgumentException)) throw e;
            out.put("error", e.getCause().getMessage());
        }
        return out;
    }
}
