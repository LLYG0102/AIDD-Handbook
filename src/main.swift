import AppKit
import WebKit

/// Only the compact card lives on the desktop. It never takes keyboard focus.
final class DesktopCard: NSPanel {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
}

final class FirstClick: NSView {
    var tap: ((NSPoint, Bool) -> Void)?
    weak var scrollTarget: WKWebView?
    // Preserve the trackpad's phase and momentum without opening the window.
    override func scrollWheel(with event: NSEvent) { scrollTarget?.scrollWheel(with:event) }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override var isFlipped: Bool { true }
    override func mouseDown(with event: NSEvent) {
        let point = convert(event.locationInWindow, from: nil)
        if bounds.contains(point) { tap?(point,event.modifierFlags.contains(.command)) }
    }
    override func rightMouseDown(with event: NSEvent) { (NSApp.delegate as? DeskApp)?.menuAtPointer(event, self) }
}

/// Only the title strip drags. A short click on that strip also raises the desk card.
final class Grip: NSView {
    var tap: (() -> Void)?
    private var start = NSPoint.zero, origin = NSPoint.zero
    private var moved = false
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override func resetCursorRects() { addCursorRect(bounds, cursor: .openHand) }
    override func mouseDown(with event: NSEvent) {
        moved = false
        start = NSEvent.mouseLocation
        origin = window?.frame.origin ?? .zero
    }
    override func mouseDragged(with event: NSEvent) {
        let p = NSEvent.mouseLocation
        let dx = p.x-start.x, dy = p.y-start.y
        if abs(dx)+abs(dy) < 3 && !moved { return }
        moved = true
        window?.setFrameOrigin(NSPoint(x:origin.x+dx, y:origin.y+dy))
    }
    override func mouseUp(with event: NSEvent) {
        if !moved { tap?() }
        else if let w = window { (NSApp.delegate as? DeskApp)?.finishMove(w) }
    }
    override func rightMouseDown(with event: NSEvent) { (NSApp.delegate as? DeskApp)?.menuAtPointer(event, self) }
}

final class NativeButton: NSButton {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

@MainActor final class DeskApp: NSObject, NSApplicationDelegate, NSWindowDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    // The QA build has a separate bundle identifier and preferences domain.
    let defaults = UserDefaults.standard
    var desk: DesktopCard!
    var front: NSWindow!
    var web: WKWebView!
    var tray: NSStatusItem?
    var chosenTheme:DeskTheme = .system
    var displayedTheme:DeskTheme?
    var themeMenuOpen=false
    var themeButtons=[NativeButton]()
    let desktopMark=NSImageView()
    let desktopHeader=NSView()
    private var returnAfterFullScreen = false
    var keyMonitor: Any?
    let surface = FirstClick()
    let header: CGFloat = 42
    var loaded = false, expanded = false, pending = false, switching = false
    var prefs: [String:Any] = [:]
    var deskCorner: NSPoint?, frontCorner: NSPoint?, frontSize = NSSize(width:900,height:646)
    var qa = false
    var largeCard: Bool {
        prefs["layout"] as? String == "draw" && ((prefs["current"] as? String ?? "H").count == 1 || prefs["page"] as? String == "extra")
    }
    var compactSize: NSSize {
        if largeCard { return NSSize(width:568,height:606) }
        guard (prefs["current"] as? String ?? "H").count == 1 || prefs["page"] as? String == "extra" else { return NSSize(width:416,height:434) }
        switch prefs["fontSize"] as? Int {
        case 15: return NSSize(width:444,height:478)
        case 19: return NSSize(width:536,height:550)
        default: return NSSize(width:486,height:510)
        }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        #if QA
        qa = true
        #endif
        if !qa {
            chosenTheme=savedTheme
            prefs = defaults.dictionary(forKey: "selection") ?? [:]
            if let p = defaults.string(forKey:"cardPoint") { deskCorner = NSPointFromString(p) }
            if let p = defaults.string(forKey:"panelPoint") { frontCorner = NSPointFromString(p) }
            if let p = defaults.string(forKey:"panelSize") { frontSize = NSSizeFromString(p) }
        }
        setupMenu()
        desk = makeDesktopCard()
        front = makeLookupWindow()
        position(desk, size:compactSize, corner:deskCorner)
        position(front, size:frontSize, corner:frontCorner ?? topLeft(desk))
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.add(self, name:"desk")
        web = WKWebView(frame:.zero, configuration:config)
        web.navigationDelegate = self
        web.underPageBackgroundColor = .clear
        web.allowsMagnification = false
        web.allowsBackForwardNavigationGestures = false
        web.autoresizingMask = [.width,.height]
        showTheme(chosenTheme)
        surface.scrollTarget = web
        surface.tap = { [weak self] point, cmd in self?.firstClick(point,cmd) }
        attach(to:desk)
        guard let url=Bundle.main.url(forResource:"index",withExtension:"html") else {
            fatalError("AIDD 手册 缺少资源文件")
        }
        web.loadFileURL(url, allowingReadAccessTo:url.deletingLastPathComponent())
        keyMonitor = NSEvent.addLocalMonitorForEvents(matching:.keyDown) { [weak self] e in
            guard let self, self.expanded, !self.themeMenuOpen, e.window === self.front else {return e}
            if e.keyCode==53 && !self.front.styleMask.contains(.fullScreen) {
                if let input=self.front.firstResponder as? NSTextInputClient, input.hasMarkedText() { return e }
                self.web.evaluateJavaScript("aiddHandbook.collapseFigure()") { [weak self] ok,_ in
                    if ok as? Bool != true {self?.dockCard()}
                }
                return nil
            }
            return e
        }
        NotificationCenter.default.addObserver(self,selector:#selector(displaysChanged),
                    name:NSApplication.didChangeScreenParametersNotification,object:nil)
        #if QA
        DispatchQueue.main.asyncAfter(deadline:.now()+110) { fputs("Timed out\n",stderr); exit(9) }
        #endif
    }

    func setupMenu() {
        let main=NSMenu()
        func submenu(_ name:String)->NSMenu {
            let item=NSMenuItem(title:name,action:nil,keyEquivalent:"")
            let m=NSMenu(title:name)
            main.addItem(item);item.submenu=m
            return m
        }
        let app=submenu("AIDD 手册")
        app.addItem(withTitle:"隐藏 AIDD 手册",action:#selector(NSApplication.hide(_:)),keyEquivalent:"h")
        app.addItem(withTitle:"退出 AIDD 手册",action:#selector(NSApp.terminate(_:)),keyEquivalent:"q")
        let edit=submenu("编辑")
        for (title,action,key) in [("剪切","cut:","x"),("复制","copy:","c"),("粘贴","paste:","v"),("全选","selectAll:","a")] {
            edit.addItem(withTitle:title,action:Selector(action),keyEquivalent:key)
        }
        let themes=main.addItem(withTitle:"主题",action:nil,keyEquivalent:"")
        themes.submenu=makeThemeMenu()
        let win=submenu("窗口")
        win.addItem(withTitle:"关闭窗口",action:#selector(NSWindow.performClose(_:)),keyEquivalent:"w")
        win.addItem(withTitle:"最小化",action:#selector(NSWindow.performMiniaturize(_:)),keyEquivalent:"m")
        win.addItem(withTitle:"缩放",action:#selector(NSWindow.performZoom(_:)),keyEquivalent:"")
        win.addItem(NSMenuItem.separator())
        win.addItem(withTitle:"搜索",action:#selector(launchSearch),keyEquivalent:"k").target=self
        NSApp.mainMenu=main
        NSApp.windowsMenu=win
        if !qa {
            let item=NSStatusBar.system.statusItem(withLength:NSStatusItem.squareLength)
            if let button=item.button {
                button.image=NSImage(systemSymbolName:"hexagon",accessibilityDescription:"AIDD 手册 分子速查")
                button.toolTip="AIDD 手册 · 点击速查，右键菜单"
                button.target=self;button.action=#selector(trayEvent)
                button.sendAction(on:[.leftMouseUp,.rightMouseUp])
            }
            tray=item
        }
    }
    @objc func trayEvent(){
        if let e=NSApp.currentEvent, let button=tray?.button, (e.type == .rightMouseUp || e.modifierFlags.contains(.control)) {
            menuAtPointer(e,button)
        } else { launchSearch() }
    }
    func menuAtPointer(_ event:NSEvent, _ anchor:NSView) {
        let menu = NSMenu()
        menu.addItem(withTitle:"主题",action:nil,keyEquivalent:"").submenu=makeThemeMenu()
        menu.addItem(.separator())
        for (title,action) in [("打开速查",#selector(launchSearch)),("回到桌面",#selector(dockCard)),("复位窗口位置",#selector(resetGeometry)),("退出 AIDD 手册",#selector(quit))] {
            menu.addItem(withTitle:title,action:action,keyEquivalent:"").target=self
        }
        NSMenu.popUpContextMenu(menu,with:event,for:anchor)
    }
    @objc func more(_ sender:NSButton){ if let e=NSApp.currentEvent { menuAtPointer(e,sender) } }
    @objc func quit(){ NSApp.terminate(nil) }
    @objc func launchSearch(){ present(search:true) }
    @objc func togglePanel(){ if expanded { dockCard() } else { present() } }
    func applicationShouldHandleReopen(_ sender:NSApplication, hasVisibleWindows flag:Bool)->Bool {
        present()
        return false
    }

    // A native, document-level window with the standard traffic lights, Spaces
    // behaviour, and stacking order. Only explicit user actions bring it forward.
    func makeLookupWindow()->NSWindow {
        let w=NSWindow(contentRect:NSRect(x:0,y:0,width:900,height:604),
                       styleMask:[.titled,.closable,.miniaturizable,.resizable],backing:.buffered,defer:false)
        w.title="AIDD 手册 · 分子速查"
        w.minSize=NSSize(width:824,height:572)
        w.isReleasedWhenClosed=false
        w.isRestorable=false
        w.delegate=self
        let controls=NSTitlebarAccessoryViewController()
        controls.layoutAttribute = .right
        controls.view=NSView(frame:NSRect(x:0,y:0,width:225,height:28))
        addButtons(to:controls.view,active:true,y:0,height:28)
        w.addTitlebarAccessoryViewController(controls)
        return w
    }

    func makeDesktopCard()->DesktopCard {
        let w=DesktopCard(contentRect:NSRect(x:0,y:0,width:500,height:450),
                          styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
        w.title="AIDD 手册 · 桌面速查"
        w.level=NSWindow.Level(rawValue:NSWindow.Level.normal.rawValue-1)
        w.collectionBehavior=[.canJoinAllSpaces,.stationary,.ignoresCycle,.fullScreenAuxiliary]
        w.isReleasedWhenClosed=false
        w.isRestorable=false
        w.hasShadow=true
        w.isOpaque=false
        w.backgroundColor = .clear
        w.isMovableByWindowBackground=false
        w.isExcludedFromWindowsMenu=true
        w.animationBehavior = .none
        w.hidesOnDeactivate=false
        let base=NSVisualEffectView(frame:NSRect(origin:.zero,size:w.frame.size))
        base.blendingMode = .behindWindow
        base.material = .popover
        base.state = .active
        base.wantsLayer=true
        base.layer?.cornerRadius=19
        base.layer?.cornerCurve = .continuous
        base.layer?.masksToBounds=true
        w.contentView=base
        let y=base.bounds.height-header
        desktopHeader.frame=NSRect(x:0,y:y,width:base.bounds.width,height:header)
        desktopHeader.autoresizingMask=[.width,.minYMargin]
        desktopHeader.wantsLayer=true
        base.addSubview(desktopHeader)
        desktopMark.frame=NSRect(x:14,y:y+10,width:23,height:22)
        desktopMark.image=NSImage(systemSymbolName:"hexagon.fill",accessibilityDescription:nil)
        desktopMark.autoresizingMask=[.minYMargin]
        base.addSubview(desktopMark)
        func label(_ title:String, x:CGFloat, width:CGFloat, font:NSFont, color:NSColor){
            let f=NSTextField(labelWithString:title)
            f.font=font;f.textColor=color
            f.frame=NSRect(x:x,y:y+11,width:width,height:19)
            f.autoresizingMask=[.minYMargin]
            base.addSubview(f)
        }
        label("AIDD 手册",x:42,width:82,font:.systemFont(ofSize:15,weight:.semibold),color:.labelColor)
        label("桌面速查",x:126,width:66,font:.systemFont(ofSize:13,weight:.medium),color:.secondaryLabelColor)
        let grip=Grip(frame:NSRect(x:0,y:y,width:base.bounds.width-225,height:header))
        grip.autoresizingMask=[.width,.minYMargin]
        grip.toolTip="拖动标题栏移动窗口"
        grip.tap={ [weak self] in self?.present() }
        base.addSubview(grip)
        addButtons(to:base,active:false,y:y+6,height:30)
        return w
    }

    private func addButtons(to base:NSView,active:Bool,y:CGFloat,height:CGFloat){
        let theme=NativeButton(title:"主题",target:self,action:#selector(showThemes(_:)))
        theme.bezelStyle = .rounded
        theme.image=NSImage(systemSymbolName:"paintpalette",accessibilityDescription:nil)
        theme.imagePosition = .imageLeading
        theme.frame=NSRect(x:base.bounds.width-222,y:y,width:75,height:height)
        theme.autoresizingMask=[.minXMargin,.minYMargin]
        themeButtons.append(theme)
        base.addSubview(theme)
        let b=NativeButton(title:active ? "回到桌面" : "打开速查",target:self,action:#selector(togglePanel))
        b.bezelStyle = .rounded
        b.image=NSImage(systemSymbolName: active ? "arrow.down.backward" : "arrow.up.forward",accessibilityDescription:nil)
        b.imagePosition = .imageLeading
        b.toolTip=active ? "收回桌面卡片（Esc）" : "打开速查窗口"
        b.controlSize = .regular
        b.frame=NSRect(x:base.bounds.width-145,y:y,width:105,height:height)
        b.autoresizingMask=[.minXMargin,.minYMargin]
        base.addSubview(b)
        let ellipsis=NativeButton(image:NSImage(systemSymbolName:"ellipsis.circle",accessibilityDescription:"更多选项")!,target:self,action:#selector(more(_:)))
        ellipsis.isBordered=false
        ellipsis.frame=NSRect(x:base.bounds.width-39,y:y,width:29,height:height)
        ellipsis.autoresizingMask=[.minXMargin,.minYMargin]
        base.addSubview(ellipsis)
    }

    func topLeft(_ w:NSWindow)->NSPoint {NSPoint(x:w.frame.minX,y:w.frame.maxY)}
    func position(_ w:NSWindow, size:NSSize, corner:NSPoint?) {
        let screen=NSScreen.screens.first { s in
            guard let p=corner else {return false}
            return s.frame.contains(NSPoint(x:p.x+20,y:p.y-20))
        } ?? NSScreen.main ?? NSScreen.screens[0]
        let area=screen.visibleFrame.insetBy(dx:6,dy:6)
        let p=corner ?? NSPoint(x:area.minX+18,y:area.maxY-20)
        let width=min(area.width,max(w.minSize.width,size.width))
        let height=min(area.height,max(w.minSize.height,size.height))
        w.setFrame(NSRect(x:min(max(area.minX,p.x),area.maxX-width),y:min(max(area.minY,p.y-height),area.maxY-height),width:width,height:height),display:true)
    }
    @objc func displaysChanged() {
        guard desk != nil, front != nil else{return}
        position(desk,size:compactSize,corner:deskCorner)
        if !front.styleMask.contains(.fullScreen) { position(front,size:frontSize,corner:frontCorner ?? topLeft(desk)) }
    }
    @objc func resetGeometry(){
        deskCorner=nil;frontCorner=nil;frontSize = NSSize(width:900,height:646)
        if !qa {
            for key in ["cardPoint","panelPoint","panelSize"] {defaults.removeObject(forKey:key)}
        }
        displaysChanged()
        if expanded { front.makeKeyAndOrderFront(nil) } else { desk.orderFrontRegardless() }
    }
    func finishMove(_ w:NSWindow){
        position(w,size:w.frame.size,corner:topLeft(w))
        if w === desk {
            deskCorner=topLeft(w)
            if !qa { defaults.set(NSStringFromPoint(deskCorner!),forKey:"cardPoint") }
        }else{
            frontCorner=topLeft(w)
            if !qa { defaults.set(NSStringFromPoint(frontCorner!),forKey:"panelPoint") }
        }
    }
    func windowDidMove(_ notification: Notification){
        guard let w=notification.object as? NSWindow, w===front, w.isVisible,
              !w.isMiniaturized, !w.styleMask.contains(.fullScreen) else{return}
        frontCorner=topLeft(w)
        if !qa {defaults.set(NSStringFromPoint(frontCorner!),forKey:"panelPoint")}
    }
    func windowDidEndLiveResize(_ notification: Notification){
        guard let w=notification.object as? NSWindow, w===front else{return}
        frontSize=w.frame.size
        if !qa { defaults.set(NSStringFromSize(frontSize),forKey:"panelSize") }
        finishMove(w)
    }
    func attach(to w:NSWindow){
        guard let base=w.contentView else {return}
        surface.removeFromSuperview()
        web.removeFromSuperview()
        web.frame=NSRect(x:0,y:0,width:base.bounds.width,height:base.bounds.height-(w === desk ? header : 0))
        base.addSubview(web)
        if w === desk {
            surface.frame=web.frame
            surface.autoresizingMask=[.width,.height]
            base.addSubview(surface)
        }
    }
    func store(_ values:Any?){
        guard let v=values as? [String:Any] else{return}
        prefs=v
        if !qa {defaults.set(v,forKey:"selection")}
    }
    func firstClick(_ point:NSPoint,_ command:Bool){
        guard !expanded && !switching && loaded else{return}
        switching=true
        // Resolve the tapped residue before sizing the larger panel.
        web.evaluateJavaScript("aiddHandbook.at(\(point.x),\(point.y),\(command))") { [weak self] value,_ in
            guard let self else {return}
            let response=value as? [String:Any]
            self.store(response?["state"])
            self.switching=false
            if response?["resizeOnly"] as? Bool == true {
                self.position(self.desk,size:self.compactSize,corner:self.deskCorner ?? self.topLeft(self.desk))
                return
            }
            self.present()
        }
    }
    func present(search:Bool=false) {
        guard loaded else {pending=true;return}
        guard !switching else{return}
        if expanded {
            if !qa {NSApp.activate()}
            if front.isMiniaturized {front.deminiaturize(nil)}
            front.makeKeyAndOrderFront(nil)
            if search {web.evaluateJavaScript("aiddHandbook.find()")}
            return
        }
        expanded=true
        position(front,size:frontSize,corner:frontCorner ?? topLeft(desk))
        attach(to:front)
        web.evaluateJavaScript("aiddHandbook.display(true, \(search))")
        if !qa { NSApp.activate() }
        front.makeKeyAndOrderFront(nil)
        front.makeFirstResponder(web)
        desk.orderOut(nil)
    }
    func windowShouldClose(_ sender:NSWindow)->Bool {
        guard sender === front else{return true}
        dockCard()
        return false
    }
    func windowDidExitFullScreen(_ notification:Notification){
        if returnAfterFullScreen {returnAfterFullScreen=false;dockCard()}
    }
    @objc func dockCard(){
        guard expanded else{return}
        if front.styleMask.contains(.fullScreen) {
            returnAfterFullScreen=true
            front.toggleFullScreen(nil)
            return
        }
        expanded=false
        position(desk,size:compactSize,corner:deskCorner ?? topLeft(desk))
        attach(to:desk)
        web.evaluateJavaScript("aiddHandbook.display(false)")
        desk.orderFrontRegardless()
        front.orderOut(nil)
    }
    func userContentController(_ userContentController:WKUserContentController,didReceive message:WKScriptMessage){
        guard message.frameInfo.isMainFrame, message.webView === web,
              let body=message.body as? [String:Any],let topic=body["topic"] as? String else{return}
        if topic=="copy", let smiles=body["value"] as? String, !smiles.isEmpty,
           smiles.utf8.count<2048, smiles.unicodeScalars.allSatisfy({(33...126).contains($0.value)}) {
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(smiles,forType:.string)
        }
        if topic=="settings" {store(body["value"])}
        if topic=="lift" {store(body["value"]);present()}
    }
    func webView(_ webView:WKWebView, didFinish navigation:WKNavigation!) {
        let data=(try? JSONSerialization.data(withJSONObject:prefs)) ?? Data("{}".utf8)
        let json=String(decoding:data,as:UTF8.self)
        let theme=displayedTheme ?? chosenTheme
        web.evaluateJavaScript("\(theme.script);aiddHandbook.restore(\(json));aiddHandbook.display(\(expanded))") { [weak self] _,error in
            guard let self else{return}
            if let error {NSLog("AIDD 手册: %@",error.localizedDescription);return}
            self.loaded=true
            if let latest=self.displayedTheme,latest != theme { self.web.evaluateJavaScript(latest.script) }
            if !self.expanded {self.desk.orderFrontRegardless()}
            if self.pending {self.pending=false;self.present(search:true)}
            #if QA
            Task { await self.check() }
            #endif
        }
    }
    func webViewWebContentProcessDidTerminate(_ webView:WKWebView){loaded=false;webView.reload()}
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void) {
        guard let url=action.request.url else { decisionHandler(.cancel);return }
        if url.isFileURL && action.targetFrame?.isMainFrame==true {decisionHandler(.allow);return}
        if action.navigationType == .linkActivated, url.scheme=="https",
           let host=url.host, ["pmc.ncbi.nlm.nih.gov","pubchem.ncbi.nlm.nih.gov","www.rcsb.org","web.expasy.org","stereoelectronics.org",
               "goldbook.iupac.org","www.chem.ucla.edu","iupac.qmul.ac.uk","may.chem.uh.edu","www.ebi.ac.uk","openstax.org","www.cancer.gov","medlineplus.gov","www.msdmanuals.com","clinicalinfo.hiv.gov",
               "www.ncbi.nlm.nih.gov","pubmed.ncbi.nlm.nih.gov","dailymed.nlm.nih.gov","www.dailymed.nlm.nih.gov","www.accessdata.fda.gov",
               "www.fda.gov","www.who.int","www.ema.europa.eu"].contains(host){
            NSWorkspace.shared.open(url)
        }
        decisionHandler(.cancel)
    }
}
MainActor.assumeIsolated {
let app=NSApplication.shared
let delegate=DeskApp()
app.setActivationPolicy(.regular)
app.delegate=delegate
app.run()
}
