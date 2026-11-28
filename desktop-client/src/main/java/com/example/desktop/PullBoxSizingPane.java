package com.example.desktop;
import javafx.scene.layout.BorderPane;
import javafx.scene.web.WebView;
import javafx.scene.control.Label;
import java.nio.charset.StandardCharsets;
/** Same bundled pull-box worksheet as mobile and web. */
public final class PullBoxSizingPane extends BorderPane {
    private static String resource(String name) throws java.io.IOException {
        try(var stream=PullBoxSizingPane.class.getResourceAsStream("/visual-tools/"+name)){
            if(stream==null)throw new java.io.IOException("Missing resource "+name);
            return new String(stream.readAllBytes(), StandardCharsets.UTF_8);
        }
    }
    public PullBoxSizingPane(){
        try {
            String html=resource("pull-box-calcs.html")
                .replace("<script src=\"workbench-theme.js\"></script>", "<script>"+resource("workbench-theme.js")+"</script>")
                .replace("<link rel=\"stylesheet\" href=\"readable-daylight.css?v=1\">", "<style>"+resource("readable-daylight.css")+"</style>")
                .replace("<link rel=\"stylesheet\" href=\"workbench-themes.css\">", "<style>"+resource("workbench-themes.css")+"</style>")
                .replace("</head>","<style>header nav>a{display:none}</style></head>");
            WebView view=new WebView();view.getEngine().loadContent(html,"text/html");setCenter(view);
        } catch(java.io.IOException error){setCenter(new Label("Pull box worksheet unavailable: "+error.getMessage()));}
    }
}
