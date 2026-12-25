package com.example.desktop;

import com.example.desktop.ui.CloudStatusControl;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import javafx.application.Application;
import javafx.application.Platform;
import javafx.geometry.Insets;
import javafx.geometry.Pos;
import javafx.scene.Node;
import javafx.scene.Parent;
import javafx.scene.Scene;
import javafx.scene.control.*;
import javafx.scene.layout.*;
import javafx.scene.web.WebView;
import javafx.stage.Stage;

import java.util.Map;
import java.util.Optional;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.nio.charset.StandardCharsets;
import java.util.prefs.Preferences;
import java.util.concurrent.CompletableFuture;

/** Native JavaFX Electrical Workbench shell. Cloud services provide data/APIs; core UI stays native. */
public final class ElectricalWorkbenchNativeApp extends Application {
    private final PortalClient portal = new PortalClient();
    private final ObjectMapper json = new ObjectMapper();
    private final CloudStatusControl cloudStatus = new CloudStatusControl();
    private final UpdateService updater = new UpdateService();

    private Stage stage;
    private String currentUsername;
    private String currentPassword;
    private JsonNode currentBootstrap;
    private boolean cloudVerified;
    private boolean validationRunning;
    private long accountGeneration;
    private final javafx.animation.Timeline reconnectTimer = new javafx.animation.Timeline(
        new javafx.animation.KeyFrame(javafx.util.Duration.seconds(20), e -> refreshAccount()));
    private StackPane workspace;
    private final Preferences toolPrefs = Preferences.userNodeForPackage(ElectricalWorkbenchNativeApp.class);
    private static final String APPEARANCE_KEY = "appearance.v1";
    private static final List<String> APPEARANCES = List.of("Daylight","Midnight","Warm Workshop","High Contrast");

    private String appearance() {
        String saved = toolPrefs.get(APPEARANCE_KEY,"Daylight");
        return APPEARANCES.contains(saved) ? saved : "Daylight";
    }
    private record ThemeColours(String bg,String surface,String text,String sub,String edge,String accent,String nav) {}
    private ThemeColours colours() {
        return switch (appearance()) {
            case "Midnight" -> new ThemeColours("#0b1727","#182c40","#f4f8ff","#d0deeb","#648299","#145c7b","#091625");
            case "Warm Workshop" -> new ThemeColours("#f8f0e6","#fffaf2","#392b20","#64503e","#bda88e","#79411c","#493124");
            case "High Contrast" -> new ThemeColours("#000000","#080808","#ffffff","#ffffff","#ffe15c","#003d91","#000000");
            default -> new ThemeColours("#eef3f8","#ffffff","#0f172a","#475569","#dfe7ef","#0e7490","#07111f");
        };
    }
    /**
     * Keep all paired text/surface overrides together: a legacy pastel badge
     * must not retain navy lettering when its surface becomes Midnight.
     * Restore from original styles on every switch to avoid cumulative changes.
     *
     * Preserve each component's original inline style, then re-tint only its colours.
     * This keeps native controls/calculation panes, measurements and event handlers intact.
     */
    private void applyAppearance(Node node) {
        if (node == null) return;
        final String key = "ewb.original.style";
        String original = (String) node.getProperties().get(key);
        if (original == null) {
            original = node.getStyle() == null ? "" : node.getStyle();
            node.getProperties().put(key, original);
        }
        ThemeColours theme = colours();
        String styled = original;
        if (!"Daylight".equals(appearance())) {
            styled = styled
                .replace("-fx-background-color:#eef3f8", "-fx-background-color:"+theme.bg())
                .replace("-fx-background-color:#f3f6fb", "-fx-background-color:"+theme.bg())
                .replace("-fx-background-color:white", "-fx-background-color:"+theme.surface())
                .replace("-fx-background-color:#fff;", "-fx-background-color:"+theme.surface()+";")
                .replace("-fx-background-color:#ffffff", "-fx-background-color:"+theme.surface())
                .replace("-fx-background-color:#f8fafc", "-fx-background-color:"+theme.surface())

                .replace("-fx-background-color:#edf3fa", "-fx-background-color:"+theme.surface())
                .replace("-fx-background-color:#cffafe", "-fx-background-color:"+theme.surface())
                .replace("-fx-background-color:#ecfeff", "-fx-background-color:"+theme.surface())
                .replace("-fx-background-color:#e0f2fe", "-fx-background-color:"+theme.surface())
                .replace("-fx-background-color:#16a34a", "-fx-background-color:"+theme.accent())
                .replace("-fx-text-fill:#0f4c81", "-fx-text-fill:"+theme.text())
                .replace("-fx-text-fill:#155e75", "-fx-text-fill:"+theme.text())
                .replace("-fx-text-fill:#075985", "-fx-text-fill:"+theme.text())
                .replace("-fx-text-fill:#15384f", "-fx-text-fill:"+theme.text())
                .replace("-fx-text-fill:#0e7490", "-fx-text-fill:"+theme.text())
                .replace("-fx-text-fill:#0f172a", "-fx-text-fill:"+theme.text())
                .replace("-fx-text-fill:#14263d", "-fx-text-fill:"+theme.text())
                .replace("-fx-text-fill:#334155", "-fx-text-fill:"+theme.sub())
                .replace("-fx-text-fill:#475569", "-fx-text-fill:"+theme.sub())
                .replace("-fx-text-fill:#64748b", "-fx-text-fill:"+theme.sub())
                .replace("-fx-border-color:#dfe7ef", "-fx-border-color:"+theme.edge())
                .replace("-fx-border-color:#cbd5e1", "-fx-border-color:"+theme.edge())
                .replace("-fx-background-color:#07111f", "-fx-background-color:"+theme.nav())
                .replace("-fx-background-color:#0e7490", "-fx-background-color:"+theme.accent())
                .replace("-fx-background-color:linear-gradient(to right,#050b14,#0b2743,#0e7490)",
                    "-fx-background-color:"+theme.nav())
                .replace("-fx-background-color:linear-gradient(to bottom right,#07111f,#0b2743 58%,#0e7490)",
                    "-fx-background-color:"+theme.nav());
            if (node instanceof Parent) {
                styled += ";-fx-text-base-color:"+theme.text()
                    +";-fx-control-inner-background:"+theme.surface()
                    +";-fx-base:"+theme.surface()+";";
            }
        }
        if (!styled.equals(node.getStyle())) node.setStyle(styled);
        if (node instanceof Parent parent)
            for (Node child : parent.getChildrenUnmodifiable()) applyAppearance(child);
    }


    private static final String BG = "-fx-background-color:linear-gradient(to bottom right,#07111f,#0b2743 58%,#0e7490);";
    private static final String CARD = "-fx-background-color:white;-fx-background-radius:16;-fx-border-color:#dfe7ef;-fx-border-radius:16;";
    private static final String INPUT = "-fx-background-color:white;-fx-border-color:#cbd5e1;-fx-border-radius:9;-fx-background-radius:9;-fx-padding:10 11;";
    private static final String PRIMARY = "-fx-background-color:#0e7490;-fx-text-fill:white;-fx-font-weight:bold;-fx-background-radius:9;-fx-padding:10 14;";
    private static final String NAV = "-fx-background-color:transparent;-fx-text-fill:#dbeafe;-fx-font-weight:bold;-fx-font-size:13px;-fx-alignment:center-left;-fx-padding:11 13;-fx-background-radius:9;";

    @Override public void start(Stage stage) {
        this.stage = stage;
        stage.setTitle("Electrical Workbench Desktop");
        stage.setMinWidth(980); stage.setMinHeight(680);
        showLogin();
        stage.show();
        CompletableFuture.supplyAsync(() -> RememberedDesktopSession.load(portal.baseUrl()))
            .thenAccept(saved -> Platform.runLater(() -> {
                if (currentUsername != null || accountGeneration != 0) return;
                if (saved.isPresent()) {
                    var previous = saved.get();
                    currentUsername = previous.username();
                    currentPassword = previous.password();
                    currentBootstrap = previous.bootstrap();
                    cloudVerified = false;
                    cloudStatus.setState(CloudConnectionState.OFFLINE,"Remembered sign-in · local tools ready");
                    showWorkspace();
                    refreshAccount();
                } else checkCloud();
            }));
        reconnectTimer.setCycleCount(javafx.animation.Animation.INDEFINITE);
        reconnectTimer.play();
    }

    @Override public void stop() { reconnectTimer.stop(); DesktopAccountSync.disconnect(); }

    private void signOut() {
        accountGeneration++;
        RememberedDesktopSession.clear();
        DesktopAccountSync.disconnect();
        currentUsername=null; currentPassword=null; currentBootstrap=null; cloudVerified=false;
        showLogin(); checkCloud();
    }

    private long lastVerifiedAt;
    private void refreshAccount() {
        if (currentUsername == null || validationRunning) return;
        if (cloudVerified && System.currentTimeMillis() - lastVerifiedAt < 60_000L) return;
        String user = currentUsername, secret = currentPassword;
        long generation = accountGeneration;
        validationRunning = true;
        CompletableFuture.supplyAsync(() -> {
            try { return RememberedDesktopSession.verifiedBootstrap(json.readTree(portal.bootstrap(user,secret))); }
            catch(Exception ex) { throw new RuntimeException(ex); }
        }).whenComplete((profile,err) -> Platform.runLater(() -> {
            validationRunning = false;
            if (generation != accountGeneration || !user.equals(currentUsername) || !secret.equals(currentPassword)) return;
            if (err != null) {
                if (unwrap(err) instanceof SecurityException) {
                    signOut();
                    new Alert(Alert.AlertType.WARNING,"Your account needs a new online sign-in. Local records have been kept.").show();
                } else {
                    cloudVerified=false; DesktopAccountSync.disconnect();
                    cloudStatus.setState(CloudConnectionState.OFFLINE,"Cloud unavailable · local tools ready");
                }
                return;
            }
            if (!user.equals(profile.path("user").path("username").asText())) return;
            boolean wasOffline = !cloudVerified;
            currentBootstrap=profile; cloudVerified=true; lastVerifiedAt=System.currentTimeMillis();
            boolean saved=RememberedDesktopSession.save(portal.baseUrl(),user,secret,profile);
            if (wasOffline) DesktopAccountSync.configure(user,secret);
            cloudStatus.setState(CloudConnectionState.AUTHENTICATED,saved?"Account verified · sign-in remembered":"Account verified · secure storage unavailable");
        }));
    }

    private void checkCloud() {
        cloudStatus.setState(CloudConnectionState.CONNECTING, "Checking " + portal.baseUrl());
        CompletableFuture.runAsync(() -> {
            try {
                boolean ok = portal.health();
                cloudStatus.setState(ok ? CloudConnectionState.ONLINE : CloudConnectionState.OFFLINE,
                    ok ? "Connected to " + portal.baseUrl() : "Cloud service is waking or unavailable");
            } catch (Exception ex) { cloudStatus.setState(CloudConnectionState.OFFLINE, ex.getMessage()); }
        });
    }

    private void showLogin() {
        BorderPane root = new BorderPane(); root.setStyle(BG);
        VBox hero = new VBox(17); hero.setPadding(new Insets(58)); hero.setAlignment(Pos.CENTER_LEFT);
        Label brand = new Label("ELECTRICAL WORKBENCH"); brand.setStyle("-fx-text-fill:#67e8f9;-fx-font-weight:bold;-fx-font-size:12px;");
        Label title = new Label("A Canadian electrician workspace\nthat stays native JavaFX.");
        title.setStyle("-fx-text-fill:white;-fx-font-size:35px;-fx-font-weight:bold;");
        Label detail = new Label("CEC calculators, Red Seal study, engineering power systems, field troubleshooting, project records, apprenticeship tracking and code news in one desktop application.");
        detail.setWrapText(true); detail.setMaxWidth(455); detail.setStyle("-fx-text-fill:#cbd5e1;-fx-font-size:15px;-fx-line-spacing:4px;");
        HBox cloud = new HBox(cloudStatus); cloud.setStyle("-fx-background-color:rgba(255,255,255,.10);-fx-background-radius:10;-fx-padding:5 8;");
        hero.getChildren().addAll(brand,title,detail,cloud);

        VBox loginCard = new VBox(12); loginCard.setMaxWidth(390); loginCard.setPadding(new Insets(34));
        loginCard.setStyle("-fx-background-color:white;-fx-background-radius:20;-fx-effect:dropshadow(gaussian,rgba(0,0,0,.24),28,0,0,10);");
        Label loginTitle = new Label("Sign in"); loginTitle.setStyle("-fx-font-size:26px;-fx-font-weight:bold;-fx-text-fill:#0f172a;");
        TextField username = new TextField(); username.setPromptText("Username"); username.setStyle(INPUT);
        PasswordField password = new PasswordField(); password.setPromptText("Password"); password.setStyle(INPUT);
        Label message = new Label(); message.setWrapText(true); message.setStyle("-fx-text-fill:#b91c1c;-fx-font-size:12px;");
        Button login = new Button("Sign in to Electrical Workbench"); login.setMaxWidth(Double.MAX_VALUE); login.setDefaultButton(true); login.setStyle(PRIMARY);
        login.setOnAction(e -> {
            login.setDisable(true); login.setText("Connecting…"); message.setText("");
            accountGeneration++;
            String u=username.getText().trim(), p=password.getText();
            CompletableFuture.supplyAsync(() -> { try { return portal.bootstrap(u,p); } catch(Exception ex){ throw new RuntimeException(ex); } })
                .whenComplete((body,err)->Platform.runLater(()->{
                    login.setDisable(false); login.setText("Sign in to Electrical Workbench");
                    if(err!=null){Throwable c=unwrap(err);message.setText(message(c));cloudStatus.setState(CloudConnectionState.DEGRADED,"Sign-in failed");return;}
                    try{JsonNode verified=RememberedDesktopSession.verifiedBootstrap(json.readTree(body));currentUsername=verified.path("user").path("username").asText();currentPassword=p;currentBootstrap=verified;cloudVerified=true;lastVerifiedAt=System.currentTimeMillis();boolean saved=RememberedDesktopSession.save(portal.baseUrl(),currentUsername,p,verified);DesktopAccountSync.configure(currentUsername,p);cloudStatus.setState(CloudConnectionState.AUTHENTICATED,saved?"Account verified · sign-in remembered":"Account verified · secure storage unavailable");showWorkspace();}
                    catch(Exception ex){message.setText("The cloud returned an invalid response.");}
                }));
        });
        Button accountAccess = new Button("Create account / verify / recover login");
        accountAccess.setMaxWidth(Double.MAX_VALUE);
        accountAccess.setStyle("-fx-background-color:#f8fafc;-fx-text-fill:#0f4c81;-fx-border-color:#c7d9e8;-fx-border-radius:8;-fx-background-radius:8;-fx-padding:9 10;-fx-font-weight:bold;");
        accountAccess.setOnAction(e -> DesktopAccountAccess.showBeforeSignIn());
        loginCard.getChildren().addAll(loginTitle,new Label("Sign in online once. Windows remembers your sign-in securely."),fieldLabel("Username"),username,fieldLabel("Password"),password,login,accountAccess,message);

        GridPane layout=new GridPane();ColumnConstraints left=new ColumnConstraints();left.setPercentWidth(55);ColumnConstraints right=new ColumnConstraints();right.setPercentWidth(45);layout.getColumnConstraints().addAll(left,right);layout.add(hero,0,0);StackPane wrap=new StackPane(loginCard);wrap.setPadding(new Insets(40));layout.add(wrap,1,0);root.setCenter(layout);
        stage.setScene(new Scene(root,1040,680));
        applyAppearance(root);
    }

    private void showWorkspace() {
        BorderPane root=new BorderPane();root.setStyle("-fx-background-color:#eef3f8;");
        HBox top=new HBox(12);top.setAlignment(Pos.CENTER_LEFT);top.setPadding(new Insets(12,18,12,18));top.setStyle("-fx-background-color:linear-gradient(to right,#050b14,#0b2743,#0e7490);");
        Label brand=new Label("⚡ Electrical Workbench Canada");brand.setStyle("-fx-text-fill:white;-fx-font-size:18px;-fx-font-weight:bold;");
        Label version=new Label("Installed v"+updater.currentVersion());version.setStyle("-fx-text-fill:#a5f3fc;-fx-font-size:12px;-fx-font-weight:bold;");Region push=new Region();HBox.setHgrow(push,Priority.ALWAYS);
        Button update=new Button("Check for Updates");update.setVisible(true);update.setManaged(true);update.setStyle("-fx-background-color:#16a34a;-fx-text-fill:white;-fx-font-weight:bold;-fx-background-radius:8;-fx-padding:7 10;");
        update.setOnAction(e->checkForUpdates(update,true));
        HBox cloud=new HBox(cloudStatus);cloud.setStyle("-fx-background-color:rgba(255,255,255,.10);-fx-background-radius:9;-fx-padding:4 7;");

        MenuButton appearanceMenu = new MenuButton("◐ Theme");
        appearanceMenu.setStyle("-fx-background-color:#edf3fa;-fx-text-fill:#15384f;-fx-background-radius:9;-fx-padding:6 10;");
        appearanceMenu.setTooltip(new Tooltip("Change the colour theme for the desktop application"));
        ToggleGroup appearanceOptions = new ToggleGroup();
        for (String name : APPEARANCES) {
            RadioMenuItem item = new RadioMenuItem(name);
            item.setToggleGroup(appearanceOptions);
            item.setSelected(name.equals(appearance()));
            item.setOnAction(event -> {
                toolPrefs.put(APPEARANCE_KEY,name);
                if (stage.getScene() != null) applyAppearance(stage.getScene().getRoot());
            });
            appearanceMenu.getItems().add(item);
        }
        Button logout=new Button("Sign out");logout.setStyle("-fx-background-color:rgba(255,255,255,.10);-fx-text-fill:white;-fx-border-color:rgba(255,255,255,.20);-fx-border-radius:8;-fx-background-radius:8;-fx-padding:7 10;");logout.setOnAction(e->signOut());
        top.getChildren().addAll(brand,version,push,appearanceMenu,update,cloud,logout);root.setTop(new VBox(top,RetirementNotice.banner(this::showRetirement)));checkForUpdates(update,false);

        VBox nav=new VBox(6);nav.setPadding(new Insets(18,12,18,12));nav.setPrefWidth(225);nav.setStyle("-fx-background-color:#07111f;");
        Label navTitle=new Label("WORKSPACE");navTitle.setStyle("-fx-text-fill:#67e8f9;-fx-font-size:10px;-fx-font-weight:bold;-fx-padding:0 8 7 8;");
        Button home=navButton("⌂  Home"), calculators=navButton("🧮  Find a Tool"), engineering=navButton("⚙  Power Systems"), learn=navButton("🎓  Learn"), field=navButton("✓  Testing & Records"), safety=navButton("🦺  Safety"), projects=navButton("📁  Saved Projects"), career=navButton("📈  Trade Hours & Career"), business=navButton("🏢  Business Team"), news=navButton("⚡  Code News"), chatgpt=navButton("🤖  Ask ChatGPT"), profile=navButton("👤  Profile");
        nav.getChildren().addAll(navTitle,home,calculators,engineering,learn,field,safety,projects,career);
        if(isEnterpriseOwner()) nav.getChildren().add(business);
        nav.getChildren().addAll(news,chatgpt,profile);
        ScrollPane navScroll = new ScrollPane(nav);
        navScroll.setFitToWidth(true);
        navScroll.setHbarPolicy(ScrollPane.ScrollBarPolicy.NEVER);
        navScroll.setVbarPolicy(ScrollPane.ScrollBarPolicy.AS_NEEDED);
        navScroll.setPrefWidth(240);
        navScroll.setStyle("-fx-background:#07111f;-fx-background-color:#07111f;-fx-border-color:transparent;");
        root.setLeft(navScroll);

        workspace=new StackPane();workspace.setPadding(new Insets(22));root.setCenter(workspace);
        home.setOnAction(e->setWorkspace(buildHome()));calculators.setOnAction(e->setWorkspace(buildHome()));engineering.setOnAction(e->setWorkspace(buildEngineering()));learn.setOnAction(e->setWorkspace(buildPlatform("Learn")));field.setOnAction(e->setWorkspace(buildPlatform("Field")));safety.setOnAction(e->setWorkspace(buildSafety()));projects.setOnAction(e->setWorkspace(buildPlatform("Projects")));career.setOnAction(e->setWorkspace(buildPlatform("Career")));business.setOnAction(e->setWorkspace(new EnterpriseTeamPane(portal,currentUsername,currentPassword)));news.setOnAction(e->setWorkspace(buildNews()));chatgpt.setOnAction(e->setWorkspace(AskChatGptView.create(currentUsername)));profile.setOnAction(e->setWorkspace(buildProfile()));setWorkspace(buildHome());
        stage.setScene(new Scene(root,1320,830));
        applyAppearance(root);
    }

    private Node buildHome() {
        JsonNode account=currentBootstrap.path("user");String name=account.path("displayName").asText(account.path("username").asText("user"));String rawTier=account.path("subscriptionTier").asText("TIER_1");String tier="TIER_4".equals(rawTier)?"BUSINESS / ENTERPRISE":rawTier.replace('_',' ');
        VBox page=new VBox(18);Label hello=new Label("Welcome, "+name);hello.setStyle("-fx-font-size:26px;-fx-font-weight:bold;-fx-text-fill:#0f172a;");Label tierLabel=new Label(tier);tierLabel.setStyle("-fx-background-color:#cffafe;-fx-text-fill:#155e75;-fx-background-radius:999;-fx-padding:5 9;-fx-font-weight:bold;");HBox head=new HBox(12,hello,tierLabel);head.setAlignment(Pos.CENTER_LEFT);
        Label note=new Label("Start with one job. Choose from common tasks, or search for a specialist tool. Enter values → verify the result → save or export. Native tools work offline where indicated.");note.setWrapText(true);note.setStyle("-fx-text-fill:#64748b;-fx-font-size:14px;");
        Button fieldOperations=new Button("Enterprise field operations & assignments (online)");fieldOperations.setStyle(PRIMARY);fieldOperations.setVisible(isEnterpriseOwner());fieldOperations.setManaged(isEnterpriseOwner());fieldOperations.setOnAction(e->openFieldPage("/field-operations.html"));
        Label managedNotice=new Label();managedNotice.setWrapText(true);managedNotice.setVisible(false);managedNotice.setManaged(false);managedNotice.setStyle("-fx-background-color:#ecfeff;-fx-border-color:#a5f3fc;-fx-border-radius:10;-fx-background-radius:10;-fx-padding:10 12;-fx-text-fill:#155e75;-fx-font-weight:bold;");
        CompletableFuture.supplyAsync(()->{try{return portal.enterpriseMembership(currentUsername,currentPassword);}catch(Exception ex){return null;}}).thenAccept(body->Platform.runLater(()->{
            if(body==null)return;
            try{JsonNode membership=json.readTree(body);if(!membership.path("managed").asBoolean(false))return;String businessName=membership.path("businessName").asText(membership.path("ownerUsername").asText("Business account"));String assigned=membership.path("assignedTier").asText("TIER_1").replace('_',' ');String role=membership.path("roleLabel").asText("");managedNotice.setText("🏢 Business-managed account · "+businessName+" · "+assigned+(role.isBlank()?"":" · "+role));managedNotice.setVisible(true);managedNotice.setManaged(true);fieldOperations.setVisible(true);fieldOperations.setManaged(true);}catch(Exception ignored){}
        }));
        TilePane tiles=new TilePane();tiles.setHgap(12);tiles.setVgap(12);tiles.setPrefColumns(2);
        tiles.getChildren().addAll(
            tile("Electrician’s Calculator","Offline fractional measurements, electrical formulas and history",()->setWorkspace(buildLocalElectricianCalculator())),
            tile("Size a Circuit","Conductor ampacity, voltage drop and 2D/3D review",()->setWorkspace(new CircuitReviewPane(json,currentUsername))),
            tile("Electrical Formula & Design Tools","Integrated design, transformer loads, derating and detailed formulas",()->setWorkspace(buildCalculators())),
            tile("⚙ Motor Starter & Drive Selector","Choose DOL, wye-delta, soft starter, VFD, capacitor-start or DC controls with nameplate and duty checks",()->openFieldPage("/motor-starter-selector.html")),
            tile("⚙ Power System Analysis","Per-unit, base values, transformer impedance, transmission lines, symmetrical components, sequence faults and short-circuit tools",()->setWorkspace(buildEngineering())),
            tile("🎓 Red Seal Study & Daily Quiz","Red Seal daily quiz, CEC navigator, formulas, control trainer and province profile",()->setWorkspace(buildPlatform("Learn"))),
            tile("✓ Testing & Equipment Records","Nameplates, commissioning and inspection records",()->setWorkspace(buildPlatform("Field"))),
             tile("▣ Pull Box Dimensions","Multi-row entries, worked dimensions and rotatable 3D",()->setWorkspace(new PullBoxSizingPane())),
             tile("◉ Conduit & Box Fill","Conduit sizing with 2D cross-section, rotatable 3D and mixed conductor areas",()->setWorkspace(new FillCalculatorPane())),
             tile("Wire Nut & Connector Sizing","Testing preview: compare wire nuts, Marrettes and lever splices",()->openFieldPage("/wire-connector-selector.html")),
             tile("↪ Conduit Bend Marks & Calibration","Bend layouts, field instructions and saved bender measurements",()->setWorkspace(new ConduitBendingFieldPane())),
             tile("↓ Underground Burial Depth · LV & HV","Check CEC Table 53 cover, site/utility requirements and trench-bottom depth",()->openFieldPage("/burial-depth.html")),
             tile("▤ 3D Strut Rack Builder","Plan panel and disconnect racks, rotate the layout, calculate channel cuts and export a hardware list",()->openFieldPage("/strut-rack-builder.html")),
             tile("🛠 Equipment Troubleshooting","Offline motor, VFD, PLC, protection and Epiroc-style mining diagnostic guides",()->{
                 VBox diagnostics=new VBox(8);
                 Button reference=new Button("Detailed reference (internet required)");
                 reference.setOnAction(event->openFieldPage("/troubleshooting-kb.html"));
                 Node local=new TroubleshootingKnowledgePane();VBox.setVgrow(local,Priority.ALWAYS);
                 diagnostics.getChildren().addAll(reference,local);setWorkspace(diagnostics);
             }),
             tile("📐 Drawing Takeoff","Scale drawing runs and estimate materials",()->openFieldPage("/field-suite.html#blueprint")),
             tile("Build a Job Quote","Materials, labour and tax",()->openFieldPage("/field-suite.html#quote")),
             tile("Motor Control Simulator","Starter logic and interlocks",()->openFieldPage("/field-suite.html#controls")),
             tile("One-line Drawing","One-lines with switchgear and MCCs; load flow, faults, coordination and ETAP Excel files",()->openFieldPage("/one-line.html")),
             tile("Electrical Code Reference","CEC/OESC rule starting points and related tools",()->openFieldPage("/field-suite.html#code")),

            tile("🦺 Electrical Safety","PPE rating checks, approach-distance planning, unsafe-condition photos, glove testing and safety-equipment maintenance",()->setWorkspace(buildSafety())),
            tile("📁 Saved Projects","Projects, equipment records, material takeoffs, saved field records and cable planning",()->{
                VBox workspace=new VBox(8);
                Button history=new Button("Full project history (online)"), records=new Button("Account records & export (online)");
                history.setOnAction(e->openFieldPage("/field-suite.html#projects"));
                records.setOnAction(e->openFieldPage("/account-records.html"));
                Node local=buildPlatform("Projects");VBox.setVgrow(local,Priority.ALWAYS);
                workspace.getChildren().addAll(new HBox(8,history,records),local);setWorkspace(workspace);
            }),
            tile("📈 Trade Hours & Career","Hours/skills tracking, credential wallet, wage calculator and official job resources",()->setWorkspace(buildPlatform("Career"))),
            tile("🤖 Ask ChatGPT","Connect your ChatGPT account and use an eligible ChatGPT plan in a native JavaFX chat workspace",()->setWorkspace(AskChatGptView.create(currentUsername))),
            tile("⚡ CEC / OESC Code News","Live ESA/OESC bulletins and code notices in native JavaFX",()->setWorkspace(buildNews()))
        );
        Set<String> represented=Set.of("wire-connector-selector","electrician-calculator","calc-voltage","calc-conduit-fill","calc-box-fill","conduit-marks","bender-calibrate","pull-box","burial-depth","strut-rack","calc-drives","power","fault","takeoff","quote","motor-control","one-line","code-reference","projects","commission","nameplates","code-updates");
        // Tiles that stand for a shared tool also answer to its search words.
        Map<String,String> sharedTiles=Map.of("calc-voltage","Size a Circuit","calc-conduit-fill","◉ Conduit & Box Fill","calc-box-fill","◉ Conduit & Box Fill","conduit-marks","↪ Conduit Bend Marks & Calibration","bender-calibrate","↪ Conduit Bend Marks & Calibration","pull-box","▣ Pull Box Dimensions","calc-drives","⚙ Motor Starter & Drive Selector","fault","🛠 Equipment Troubleshooting","commission","✓ Testing & Equipment Records","motor-control","Motor Control Simulator");
        try(var stream=getClass().getResourceAsStream("/visual-tools/tool-directory.json")){
            if(stream!=null)for(JsonNode task:json.readTree(stream)){
                String id=task.path("id").asText(),words=task.path("keywords").asText();
                if(represented.contains(id)){
                    for(Node n:tiles.getChildren())if(n.getProperties().getOrDefault("toolTitle","").equals(sharedTiles.get(id)))n.setUserData(n.getUserData()+" "+words);
                    continue;
                }
                String route=task.path("path").asText(),title=task.path("name").asText();
                Node added=tile(title,task.path("description").asText(),()->openFieldPage(route));
                added.setUserData(added.getUserData()+" "+words);
                tiles.getChildren().add(added);
            }
        }catch(Exception ignored){/* Native directory remains available. */}
        if(isEnterpriseOwner()) tiles.getChildren().add(tile("🏢 Business / Enterprise","Manage electricians, apprentices, field roles and Tier 1–3 business seats",()->setWorkspace(new EnterpriseTeamPane(portal,currentUsername,currentPassword))));
        VBox info=new VBox(8);info.setPadding(new Insets(18));info.setStyle(CARD);Label infoTitle=new Label("Native desktop architecture");infoTitle.setStyle("-fx-font-size:18px;-fx-font-weight:bold;-fx-text-fill:#0f172a;");Label infoText=new Label("The UI remains JavaFX. Calculations can use cloud APIs, while quiz history, projects, field sheets, apprenticeship hours and credentials are stored locally for offline use. Engineering Power is embedded inside the desktop app and uses the same account tier permissions as the cloud portal.");infoText.setWrapText(true);infoText.setStyle("-fx-text-fill:#475569;-fx-line-spacing:3px;");info.getChildren().addAll(infoTitle,infoText);
        ToggleButton showSpecialist=new ToggleButton("All tools");
        showSpecialist.setStyle("-fx-padding:11 12;-fx-background-radius:9;");
        TextField findTool=new TextField();
        findTool.setPromptText("Search by job: conduit, motor, fuse, voltage drop, relay, quote…");
        findTool.setStyle(INPUT);
        findTool.setMinHeight(46);
        HBox.setHgrow(findTool,Priority.ALWAYS);
        ToggleButton favOnly=new ToggleButton("★ Favourites");
        ToggleButton recentOnly=new ToggleButton("Recently used");
        Button clearRecent=new Button("Clear recent");
        favOnly.setStyle("-fx-padding:11 12;-fx-background-radius:9;");
        recentOnly.setStyle("-fx-padding:11 12;-fx-background-radius:9;");
        clearRecent.setStyle("-fx-padding:11 12;-fx-background-radius:9;");
        FlowPane filterButtons=new FlowPane();
        filterButtons.setHgap(8);filterButtons.setVgap(8);
        filterButtons.getChildren().addAll(showSpecialist,favOnly,recentOnly,clearRecent);
        VBox finder=new VBox(9,findTool,filterButtons);
        finder.setStyle("-fx-padding:8 0;");
        final List<Node> originalTiles=new ArrayList<>(tiles.getChildren());
        final Set<String> commonJobs=Set.of(
            "Size a Circuit","▣ Pull Box Dimensions","◉ Conduit & Box Fill","⚙ Power System Analysis",
            "🎓 Red Seal Study & Daily Quiz","✓ Testing & Equipment Records",
            "↪ Conduit Bend Marks & Calibration","🛠 Equipment Troubleshooting",
            "🦺 Electrical Safety","📁 Saved Projects");
        Runnable filterTiles=()->{
            String search=findTool.getText().trim().toLowerCase(Locale.ROOT);
            Set<String> favourites=new LinkedHashSet<>(loadToolShortcuts("favourites"));
            List<String> recently=loadToolShortcuts("recent");
            for(Node n:originalTiles){
                String taskName=String.valueOf(n.getProperties().getOrDefault("toolTitle",""));
                String terms=String.valueOf(n.getUserData()).toLowerCase(Locale.ROOT);
                boolean matches=Arrays.stream(search.split("\\s+")).allMatch(terms::contains);
                boolean show=matches&&(showSpecialist.isSelected()||!search.isBlank()||commonJobs.contains(taskName)||favourites.contains(taskName))
                    &&(!favOnly.isSelected()||favourites.contains(taskName))
                    &&(!recentOnly.isSelected()||recently.contains(taskName));
                n.setVisible(show);n.setManaged(show);
            }
            originalTiles.sort(Comparator.comparingInt((Node n)->{
                String taskName=String.valueOf(n.getProperties().get("toolTitle"));
                if(favourites.contains(taskName))return 0;
                int index=recently.indexOf(taskName);
                return index<0?1000:index+1;
            }));
            tiles.getChildren().setAll(originalTiles);
        };
        findTool.textProperty().addListener((observable,oldText,newText)->filterTiles.run());
        favOnly.setOnAction(e->{if(favOnly.isSelected())recentOnly.setSelected(false);filterTiles.run();});
        recentOnly.setOnAction(e->{if(recentOnly.isSelected())favOnly.setSelected(false);filterTiles.run();});
        showSpecialist.setOnAction(e->filterTiles.run());
        clearRecent.setOnAction(e->{storeToolShortcuts("recent",List.of());filterTiles.run();});
        filterTiles.run();
        Label taskSteps=new Label("1  Find a task     2  Enter values     3  Verify result     4  Save / export");
        taskSteps.setWrapText(true);
        taskSteps.setStyle("-fx-font-size:13px;-fx-text-fill:#075985;-fx-font-weight:bold;");
        Label toolNote=new Label("Common jobs are shown first. Search or choose All tools to see more tasks. Your favourites and recent tasks stay on this Windows device.");
        toolNote.setStyle("-fx-font-size:12px;-fx-text-fill:#64748b;");toolNote.setWrapText(true);
        page.getChildren().addAll(head,note,managedNotice,fieldOperations,taskSteps,finder,tiles,toolNote,new TitledPane("About local and cloud records",info));ScrollPane scroll=new ScrollPane(page);scroll.setFitToWidth(true);scroll.setStyle("-fx-background:transparent;-fx-background-color:transparent;");return scroll;
    }

    private void openFieldPage(String path) {
        if(path.equals("/electrician-calculator.html")){setWorkspace(buildLocalElectricianCalculator());return;}
        // Project tools keep their account records on the portal while it can be reached. One-line drawings made while online are kept in the browser, so online use stays there.
        if(PackagedWorksheets.has(path)&&!(cloudVerified&&(path.startsWith("/field-suite.html")||path.startsWith("/one-line.html")))){setWorkspace(PackagedWorksheets.open(path,this::openFieldPage));return;}
        if (!cloudVerified) {
            if (path.startsWith("/start.html")) { setWorkspace(buildCalculators()); return; }
            new Alert(Alert.AlertType.INFORMATION,"This cloud tool requires an internet connection. Local tools are available from Home.").show();
            return;
        }
        try {
            java.awt.Desktop.getDesktop().browse(java.net.URI.create(portal.baseUrl()+path));
        } catch (Exception e) {
            new Alert(Alert.AlertType.ERROR, "Unable to open Field Suite page: "+e.getMessage()).showAndWait();
        }
    }

    private Node buildLocalElectricianCalculator(){
        try {
            var folder=java.nio.file.Path.of(System.getProperty("user.home"),".electrical-workbench","offline-calculator");
            java.nio.file.Files.createDirectories(folder);
            var file=folder.resolve("electrician-calculator.html");
            try(var in=getClass().getResourceAsStream("/visual-tools/electrician-calculator.html")){
                if(in==null)throw new java.io.IOException("Bundled calculator missing");
                java.nio.file.Files.copy(in,file,java.nio.file.StandardCopyOption.REPLACE_EXISTING);
            }
            WebView web=new WebView();
            var engine=web.getEngine();engine.setUserDataDirectory(folder.resolve("web-data").toFile());
            engine.load(file.toUri().toString());
            return web;
        }catch(Exception e){return new Label("Offline calculator unavailable: "+e.getMessage());}
    }

    private Node buildCalculators(){return new NativeCalculatorPane(portal,json,currentUsername,currentPassword);}

    private Node buildEngineering() {
        if (!cloudVerified) return new Label("Engineering Power requires online account verification.");
        VBox root=new VBox(10);
        Label title=new Label("Engineering Power Systems");title.setStyle("-fx-font-size:25px;-fx-font-weight:bold;-fx-text-fill:#0f172a;");
        Label status=new Label("Loading authenticated Engineering Power workspace…");status.setStyle("-fx-text-fill:#64748b;");
        WebView web=new WebView();web.setContextMenuEnabled(true);VBox.setVgrow(web,Priority.ALWAYS);
        root.getChildren().addAll(title,status,web);
        CompletableFuture.supplyAsync(()->{try{return portal.authorizedPage("/engineering-power.html",currentUsername,currentPassword);}catch(Exception ex){throw new RuntimeException(ex);}})
            .whenComplete((html,err)->Platform.runLater(()->{
                if(err!=null){status.setText("Engineering Power unavailable: "+message(unwrap(err)));web.getEngine().loadContent("<html><body style='font-family:sans-serif;padding:24px'><h2>Engineering Power unavailable</h2><p>"+escapeHtml(message(unwrap(err)))+"</p></body></html>");return;}
                status.setText("Engineering Power · authenticated as "+currentUsername);
                web.getEngine().loadContent(html, "text/html");
            }));
        return root;
    }

    private Node buildSafety(){
        Button tools=new Button("Working at Heights & Safety Tools · Online");
        tools.setOnAction(e->openFieldPage("/health-safety.html"));
        Node existing=new SafetyPane(json,currentUsername);VBox wrapper=new VBox(10,tools,existing);VBox.setVgrow(existing,Priority.ALWAYS);return wrapper;
    }
    private Node buildPlatform(String area){return new ElectricianPlatformPane(json,currentUsername,area);}

    private Node buildNews() {
        VBox root=new VBox(13);Label title=new Label("CEC 2024 & Ontario Code News");title.setStyle("-fx-font-size:25px;-fx-font-weight:bold;-fx-text-fill:#0f172a;");Label sub=new Label("Native JavaFX feed using the ESA/OESC backend data. Official source pages open only when you choose Open official source.");sub.setWrapText(true);sub.setStyle("-fx-text-fill:#64748b;");
        HBox controls=new HBox(9);controls.setAlignment(Pos.CENTER_LEFT);ComboBox<String> filter=new ComboBox<>();filter.getItems().addAll("All","Urgent","Important","Technical","Info","OESC Bulletin","CEC/OESC Code Notice");filter.setValue("All");Button refresh=new Button("Refresh");refresh.setStyle(PRIMARY);Label checked=new Label("Loading…");checked.setStyle("-fx-text-fill:#64748b;-fx-font-size:12px;");controls.getChildren().addAll(filter,refresh,checked);
        VBox feed=new VBox(10);ScrollPane scroll=new ScrollPane(feed);scroll.setFitToWidth(true);scroll.setStyle("-fx-background:transparent;-fx-background-color:transparent;");VBox.setVgrow(scroll,Priority.ALWAYS);JsonNode[] snapshot={null};
        Runnable render=()->{feed.getChildren().clear();if(snapshot[0]==null)return;for(JsonNode item:snapshot[0].path("items")){String selected=filter.getValue(),severity=item.path("severity").asText(""),type=item.path("type").asText("");boolean show="All".equals(selected)||selected.equalsIgnoreCase(severity)||selected.equals(type);if(show)feed.getChildren().add(newsCard(item));}if(feed.getChildren().isEmpty())feed.getChildren().add(new Label("No news items match this filter."));};
        Runnable load=()->{refresh.setDisable(true);checked.setText("Loading…");feed.getChildren().setAll(new Label("Loading code news…"));CompletableFuture.supplyAsync(()->{try{return portal.electricalNews();}catch(Exception ex){throw new RuntimeException(ex);}}).whenComplete((body,err)->Platform.runLater(()->{refresh.setDisable(false);if(err!=null){checked.setText("Feed unavailable");feed.getChildren().setAll(new Label(message(unwrap(err))));return;}try{snapshot[0]=json.readTree(body);checked.setText("Last backend poll: "+snapshot[0].path("polledAt").asText("unknown"));render.run();}catch(Exception ex){checked.setText("Invalid feed response");}}));};
        refresh.setOnAction(e->load.run());filter.setOnAction(e->render.run());root.getChildren().addAll(title,sub,controls,scroll);Platform.runLater(load);return root;
    }

    private Node newsCard(JsonNode item) {
        VBox card=new VBox(7);card.setPadding(new Insets(15));card.setStyle(CARD);String severity=item.path("severity").asText("INFO");Label meta=new Label(severity+"  •  "+item.path("type").asText("")+"  •  "+item.path("dateLabel").asText(""));meta.setStyle("-fx-text-fill:#0e7490;-fx-font-size:11px;-fx-font-weight:bold;");Label title=new Label(item.path("title").asText("Untitled"));title.setWrapText(true);title.setStyle("-fx-font-size:16px;-fx-font-weight:bold;-fx-text-fill:#0f172a;");Label summary=new Label(item.path("summary").asText(""));summary.setWrapText(true);summary.setStyle("-fx-text-fill:#475569;");HBox bottom=new HBox(10);bottom.setAlignment(Pos.CENTER_LEFT);Label source=new Label(item.path("source").asText(""));source.setStyle("-fx-text-fill:#64748b;-fx-font-size:11px;");Button open=new Button("Open official source");open.setOnAction(e->{String url=item.path("url").asText("");if(!url.isBlank())getHostServices().showDocument(url);});bottom.getChildren().addAll(open,source);card.getChildren().addAll(meta,title,summary,bottom);return card;
    }

    private Node buildProfile() {
        JsonNode account=currentBootstrap.path("user");VBox root=new VBox(14);Label title=new Label("Profile & Settings");title.setStyle("-fx-font-size:25px;-fx-font-weight:bold;-fx-text-fill:#0f172a;");
        VBox profile=new VBox(10);profile.setPadding(new Insets(18));profile.setStyle(CARD);profile.setMaxWidth(650);TextField name=new TextField(account.path("displayName").asText(""));name.setStyle(INPUT);TextField email=new TextField(account.path("email").asText(""));email.setStyle(INPUT);Label saveStatus=new Label();saveStatus.setWrapText(true);Button save=new Button("Save profile");save.setStyle(PRIMARY);
        save.setOnAction(e->{save.setDisable(true);saveStatus.setText("Saving…");try{String payload=json.writeValueAsString(Map.of("displayName",name.getText(),"email",email.getText(),"avatarData",account.path("avatarData").asText("")));CompletableFuture.supplyAsync(()->{try{return portal.updateProfile(currentUsername,currentPassword,payload);}catch(Exception ex){throw new RuntimeException(ex);}}).whenComplete((body,err)->Platform.runLater(()->{save.setDisable(false);if(err!=null){saveStatus.setText(message(unwrap(err)));return;}try{((ObjectNode)currentBootstrap).set("user",json.readTree(body));saveStatus.setText("Profile saved.");}catch(Exception ex){saveStatus.setText("Saved, but could not refresh the local profile.");}}));}catch(Exception ex){save.setDisable(false);saveStatus.setText(ex.getMessage());}});
        profile.getChildren().addAll(fieldLabel("Display name"),name,fieldLabel("Email"),email,save,saveStatus);
        VBox password=new VBox(10);password.setPadding(new Insets(18));password.setStyle(CARD);password.setMaxWidth(650);Label pwTitle=new Label("Change password");pwTitle.setStyle("-fx-font-size:18px;-fx-font-weight:bold;");PasswordField current=new PasswordField();current.setPromptText("Current password");current.setStyle(INPUT);PasswordField next=new PasswordField();next.setPromptText("New password");next.setStyle(INPUT);Label pwStatus=new Label();pwStatus.setWrapText(true);Button change=new Button("Change password");change.setStyle(PRIMARY);
        change.setOnAction(e->{change.setDisable(true);pwStatus.setText("Changing…");try{String payload=json.writeValueAsString(Map.of("currentPassword",current.getText(),"newPassword",next.getText()));CompletableFuture.runAsync(()->{try{portal.changePassword(currentUsername,currentPassword,payload);}catch(Exception ex){throw new RuntimeException(ex);}}).whenComplete((v,err)->Platform.runLater(()->{change.setDisable(false);if(err!=null){pwStatus.setText(message(unwrap(err)));return;}currentPassword=next.getText();accountGeneration++;RememberedDesktopSession.clear();DesktopAccountSync.disconnect();cloudVerified=false;current.clear();next.clear();pwStatus.setText("Password changed; re-verifying remembered sign-in.");refreshAccount();}));}catch(Exception ex){change.setDisable(false);pwStatus.setText(ex.getMessage());}});
        password.getChildren().addAll(pwTitle,current,next,change,pwStatus);
        VBox accountTools=new VBox(10);accountTools.setPadding(new Insets(18));accountTools.setStyle(CARD);accountTools.setMaxWidth(650);Label accountTitle=new Label("Account, subscription & recovery");accountTitle.setStyle("-fx-font-size:18px;-fx-font-weight:bold;");String rawTier=account.path("subscriptionTier").asText("TIER_1");Label tier=new Label("Current subscription: "+("TIER_4".equals(rawTier)?"Business / Enterprise":rawTier.replace('_',' ')));tier.setStyle("-fx-text-fill:#475569;");Button billing=new Button("Open subscription / billing portal");billing.setStyle(PRIMARY);billing.setOnAction(e->getHostServices().showDocument(portal.baseUrl()+"/portal.html"));Button recovery=new Button("Create account / verify / recover login");recovery.setMaxWidth(Double.MAX_VALUE);recovery.setStyle("-fx-background-color:#f8fafc;-fx-text-fill:#0f4c81;-fx-border-color:#c7d9e8;-fx-border-radius:8;-fx-background-radius:8;-fx-padding:9 10;-fx-font-weight:bold;");recovery.setOnAction(e->DesktopAccountAccess.showBeforeSignIn());accountTools.getChildren().addAll(accountTitle,tier,billing,recovery);
        if(isEnterpriseOwner()){Button business=new Button("Manage Business Team");business.setStyle(PRIMARY);business.setOnAction(e->setWorkspace(new EnterpriseTeamPane(portal,currentUsername,currentPassword)));accountTools.getChildren().add(business);}
        root.getChildren().addAll(title,profile,password,accountTools);ScrollPane scroll=new ScrollPane(root);scroll.setFitToWidth(true);scroll.setStyle("-fx-background:transparent;-fx-background-color:transparent;");return scroll;
    }

    private boolean isEnterpriseOwner(){return cloudVerified&&currentBootstrap!=null&&"TIER_4".equals(currentBootstrap.path("user").path("subscriptionTier").asText(""));}
    private Button navButton(String text){Button b=new Button(text);b.setMaxWidth(Double.MAX_VALUE);b.setWrapText(true);b.setMinHeight(45);b.setStyle(NAV);return b;}
    private Node tile(String title,String detail,Runnable action){
        Button open=new Button(title+"\n"+detail);
        open.setWrapText(true);open.setPrefWidth(404);open.setPrefHeight(95);open.setMaxWidth(Double.MAX_VALUE);
        open.setAlignment(Pos.CENTER_LEFT);
        open.setStyle("-fx-background-color:white;-fx-text-fill:#0f172a;-fx-font-weight:bold;-fx-background-radius:14;-fx-border-color:#dbe5ef;-fx-border-radius:14;-fx-padding:12 14;-fx-font-size:13px;");
        open.setOnAction(e->{rememberToolOpened(title);action.run();});
        Button star=new Button(loadToolShortcuts("favourites").contains(title)?"★":"☆");
        star.setMinWidth(46);star.setMinHeight(46);
        star.setAccessibleText("Toggle favourite for "+title);
        star.setStyle("-fx-background-color:#e0f2fe;-fx-text-fill:#075985;-fx-font-size:21px;-fx-font-weight:bold;-fx-background-radius:10;");
        star.setOnAction(e->{
            List<String> saved=loadToolShortcuts("favourites");
            if(saved.contains(title))saved.remove(title);else saved.add(0,title);
            storeToolShortcuts("favourites",saved);
            star.setText(saved.contains(title)?"★":"☆");
        });
        HBox tile=new HBox(6,open,star);tile.setAlignment(Pos.CENTER_LEFT);
        tile.setPrefWidth(470);tile.setMinWidth(0);
        HBox.setHgrow(open,Priority.ALWAYS);
        tile.setUserData(title+" "+detail);tile.getProperties().put("toolTitle",title);
        return tile;
    }
    private String toolPreferenceKey(String type){
        String account=currentUsername==null?"":currentUsername;
        UUID id=UUID.nameUUIDFromBytes(account.getBytes(StandardCharsets.UTF_8));
        return "tool."+type+"."+id;
    }
    private List<String> loadToolShortcuts(String type){
        try{
            String raw=toolPrefs.get(toolPreferenceKey(type),"");
            return new ArrayList<>(Arrays.stream(raw.split("\\n")).filter(v->!v.isBlank()).map(v->switch(v){case "🛠 Jobsite Tools","📐 Jobsite Tools · Web"->"✓ Testing & Equipment Records";case "🧮 Find a Calculator"->"🧮 Find a Tool";case "🛠 Equipment Troubleshooting · Offline"->"🛠 Equipment Troubleshooting";default->v;}).distinct().toList());
        }catch(Exception ex){return new ArrayList<>();}
    }
    private void storeToolShortcuts(String type,List<String> values){
        try{toolPrefs.put(toolPreferenceKey(type),String.join("\n",values.stream().distinct().limit(25).toList()));}
        catch(Exception ignored){}
    }
    private void rememberToolOpened(String title){
        List<String> recent=loadToolShortcuts("recent");
        recent.remove(title);recent.add(0,title);
        storeToolShortcuts("recent",recent);
    }
    private void setWorkspace(Node node){workspace.getChildren().setAll(node);applyAppearance(node);}

    /** Says how to switch, then opens the new app's installer in the browser. */
    private void showRetirement(){
        ButtonType get=new ButtonType("Download",ButtonBar.ButtonData.OK_DONE),later=new ButtonType("Not now",ButtonBar.ButtonData.CANCEL_CLOSE);
        Alert ask=new Alert(Alert.AlertType.INFORMATION,RetirementNotice.details(DesktopAccountSync.status()),get,later);ask.initOwner(stage);ask.setTitle("Electrical Workbench");ask.setHeaderText("Move to the new Windows app");ask.getDialogPane().setMinHeight(Region.USE_PREF_SIZE);
        if(ask.showAndWait().orElse(later)!=get)return;
        java.net.URI address=RetirementNotice.download(portal.baseUrl(),System.getenv("PROCESSOR_IDENTIFIER"));
        try{java.awt.Desktop.getDesktop().browse(address);}catch(Exception e){new Alert(Alert.AlertType.ERROR,"Open this address in your browser: "+address).showAndWait();}
    }

    private void checkForUpdates(Button button){checkForUpdates(button,false);}
    private void checkForUpdates(Button button,boolean manual){
        button.setDisable(true);button.setText("Checking updates…");
        CompletableFuture.supplyAsync(()->{try{return updater.check();}catch(Exception ex){throw new RuntimeException(ex);}})
            .whenComplete((info,err)->Platform.runLater(()->{
                button.setDisable(false);
                if(err!=null){
                    button.setText("Update check failed — retry");
                    button.setOnAction(e->checkForUpdates(button,true));
                    if(manual)new Alert(Alert.AlertType.ERROR,"Could not check for updates: "+message(unwrap(err))).showAndWait();
                    return;
                }
                if(info.updateAvailable()){
                    button.setText("Update v"+info.latestVersion());
                    button.setOnAction(e->installUpdate(info,button));
                }else{
                    button.setText("Up to date");
                    button.setOnAction(e->checkForUpdates(button,true));
                }
            }));
    }
    private void installUpdate(UpdateService.UpdateInfo info,Button button){Alert confirm=new Alert(Alert.AlertType.CONFIRMATION);confirm.initOwner(stage);confirm.setTitle("Update Electrical Workbench");confirm.setHeaderText("Install version "+info.latestVersion()+"?");confirm.setContentText("The MSI will download, verify, install, and relaunch the desktop app.");Optional<ButtonType> answer=confirm.showAndWait();if(answer.isEmpty()||answer.get()!=ButtonType.OK)return;button.setDisable(true);button.setText("Downloading…");CompletableFuture.supplyAsync(()->{try{return updater.downloadAndVerify(info);}catch(Exception ex){throw new RuntimeException(ex);}}).whenComplete((msi,err)->Platform.runLater(()->{if(err!=null){button.setDisable(false);button.setText("Update v"+info.latestVersion());new Alert(Alert.AlertType.ERROR,message(unwrap(err))).showAndWait();return;}try{updater.launchInstallerAndRelaunch(msi);Platform.exit();}catch(Exception ex){button.setDisable(false);new Alert(Alert.AlertType.ERROR,ex.getMessage()).showAndWait();}}));}

    private static String escapeHtml(String text){if(text==null)return "";return text.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace("\"","&quot;");}
    private static Label fieldLabel(String text){Label l=new Label(text);l.setStyle("-fx-font-weight:bold;-fx-text-fill:#334155;-fx-font-size:12px;");return l;}
    private static Throwable unwrap(Throwable t){Throwable c=t;while(c.getCause()!=null&&c!=c.getCause())c=c.getCause();return c;}
    private static String message(Throwable t){return t.getMessage()==null?t.getClass().getSimpleName():t.getMessage();}
    public static void main(String[] args){launch(args);}
}
