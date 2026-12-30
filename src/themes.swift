import AppKit
import WebKit

private func srgb(_ rgb:UInt32)->NSColor {
    NSColor(srgbRed:CGFloat((rgb >> 16) & 255)/255,
            green:CGFloat((rgb >> 8) & 255)/255,
            blue:CGFloat(rgb & 255)/255,alpha:1)
}

enum DeskTheme: String, CaseIterable {
    case system, light, paper, mint, rose, dark, ocean, violet, graphite

    // Keep the native chrome and the small menu samples aligned with themes.css.
    private var spec:(title:String, dark:Bool, surface:UInt32, paper:UInt32, accent:UInt32) {
        switch self {
        case .system:   return ("跟随系统",false,0,0,0)
        case .light:    return ("瓷白",false,0xf4f8fa,0xfdfefe,0x006b5d)
        case .paper:    return ("暖杏",false,0xf5ebda,0xfffaf0,0x923f22)
        case .mint:     return ("薄荷",false,0xe3f3ed,0xf7fdf9,0x00614f)
        case .rose:     return ("樱粉",false,0xfae9ee,0xfff8fa,0x97335d)
        case .dark:     return ("深青",true,0x1e2a33,0x17222b,0x78e0c7)
        case .ocean:    return ("深海",true,0x122343,0x0c1933,0x80ccff)
        case .violet:   return ("暮紫",true,0x2c2441,0x211b31,0xd0afff)
        case .graphite: return ("石墨",true,0x252628,0x191a1c,0xefbd70)
        }
    }
    var title:String { spec.title }
    var surface:NSColor { self == .system ? .windowBackgroundColor : srgb(spec.surface) }
    var accent:NSColor { self == .system ? .systemTeal : srgb(spec.accent) }
    var appearance:NSAppearance? {
        self == .system ? nil : NSAppearance(named:spec.dark ? .darkAqua : .aqua)
    }
    var script:String { "document.documentElement.dataset.theme='\(rawValue)'" }
    var sample:NSImage {
        let colors=spec
        return NSImage(size:NSSize(width:34,height:18),flipped:false){ rect in
            let shape=NSBezierPath(roundedRect:rect.insetBy(dx:0.5,dy:0.5),xRadius:5,yRadius:5)
            NSGraphicsContext.saveGraphicsState()
            shape.addClip()
            if self == .system {
                srgb(0xf4f8fa).setFill();rect.fill()
                srgb(0x1e2a33).setFill()
                let half=NSBezierPath()
                half.move(to:NSPoint(x:11,y:0));half.line(to:NSPoint(x:23,y:18))
                half.line(to:NSPoint(x:34,y:18));half.line(to:NSPoint(x:34,y:0))
                half.close();half.fill()
            } else {
                srgb(colors.surface).setFill();rect.fill()
                srgb(colors.paper).setFill();NSRect(x:15,y:0,width:19,height:18).fill()
                srgb(colors.accent).setFill()
                NSBezierPath(ovalIn:NSRect(x:4,y:5,width:8,height:8)).fill()
                for y in [10,6] {
                    NSBezierPath(roundedRect:NSRect(x:18,y:y,width:y==10 ? 12 : 8,height:2),xRadius:1,yRadius:1).fill()
                }
            }
            NSGraphicsContext.restoreGraphicsState()
            NSColor.gray.withAlphaComponent(0.38).setStroke()
            shape.lineWidth=0.8;shape.stroke()
            return true
        }
    }
}

extension DeskApp: NSMenuDelegate {
    var savedTheme:DeskTheme {
        DeskTheme(rawValue:defaults.string(forKey:"theme") ?? "") ?? .system
    }
    func makeThemeMenu()->NSMenu {
        let menu=NSMenu(title:"主题")
        menu.delegate=self
        for theme in DeskTheme.allCases {
            if theme == .light || theme == .dark {
                menu.addItem(.separator())
                menu.addItem(.sectionHeader(title:theme == .light ? "浅色" : "深色"))
            }
            let option=menu.addItem(withTitle:theme.title,action:#selector(selectTheme(_:)),keyEquivalent:"")
            option.target=self
            option.representedObject=theme.rawValue
            option.image=theme.sample
            option.state=theme == chosenTheme ? .on : .off
        }
        return menu
    }
    @objc func showThemes(_ sender:NSButton) {
        let y=sender.isFlipped ? sender.bounds.maxY+4 : -4
        makeThemeMenu().popUp(positioning:nil,at:NSPoint(x:0,y:y),in:sender)
    }
    private func optionTheme(_ item:NSMenuItem?)->DeskTheme? {
        guard let name=item?.representedObject as? String else{return nil}
        return DeskTheme(rawValue:name)
    }
    func menuWillOpen(_ menu:NSMenu){
        themeMenuOpen=true
        for item in menu.items where optionTheme(item) != nil {
            item.state=optionTheme(item)==chosenTheme ? .on : .off
        }
    }
    func menu(_ menu:NSMenu,willHighlight item:NSMenuItem?){
        if let theme=optionTheme(item){showTheme(theme)}
    }
    func menuDidClose(_ menu:NSMenu){
        themeMenuOpen=false
        // AppKit can deliver the selection just after the menu closes.
        DispatchQueue.main.async { [weak self] in
            guard let self, !self.themeMenuOpen else {return}
            self.showTheme(self.chosenTheme)
        }
    }
    @objc func selectTheme(_ sender:NSMenuItem){
        guard let theme=optionTheme(sender) else{return}
        chosenTheme=theme
        defaults.set(theme.rawValue,forKey:"theme")
        showTheme(theme)
    }
    func showTheme(_ theme:DeskTheme){
        guard theme != displayedTheme else{return}
        displayedTheme=theme
        let style=theme.appearance
        desk.appearance=style
        front.appearance=style
        web.appearance=style
        front.titlebarAppearsTransparent = theme != .system
        front.backgroundColor=theme.surface
        desktopHeader.layer?.backgroundColor=theme == .system ? nil : theme.surface.cgColor
        desktopMark.contentTintColor=theme.accent
        for button in themeButtons {
            button.toolTip="切换主题 · "+theme.title
            button.contentTintColor=theme == .system ? nil : theme.accent
        }
        if loaded {web.evaluateJavaScript(theme.script)}
    }
}
