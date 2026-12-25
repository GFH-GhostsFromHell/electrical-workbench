package com.example.remoteportal.web;

import java.io.IOException;
import java.util.Map;

/** ReleaseResource with GitHub's answers supplied by the test. */
public final class ReleaseResourceFixture extends ReleaseResource {
    private final Map<String, String> answers;
    public int calls;
    public ReleaseResourceFixture(Map<String, String> answers) { this.answers = answers; }
    @Override String fetch(String url) throws IOException {
        calls++;
        String body = answers.get(url.substring("https://api.github.com/repos/GFH-GhostsFromHell/electrical-workbench/".length()));
        if (body == null) throw new IOException("GitHub returned HTTP 404");
        return body;
    }
}
