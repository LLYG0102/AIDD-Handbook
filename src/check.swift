#if QA
import AppKit
import WebKit
extension DeskApp {
    func js(_ s:String) async throws -> String {
        let val=try await web.evaluateJavaScript(s)
        return val as? String ?? ""
    }
    func pause() async throws {try await Task.sleep(nanoseconds:250_000_000)}
    func checkThemes() async throws {
        let original=defaults.string(forKey:"theme")
        defer {defaults.set(original,forKey:"theme")}
        defaults.set("removed",forKey:"theme")
        guard savedTheme == .system,themeButtons.count == 2,themeButtons.allSatisfy({$0.action == #selector(showThemes(_:))}),
              NSApp.mainMenu?.item(withTitle:"主题")?.submenu != nil else {exit(30)}
        let menu=makeThemeMenu()
        let items=menu.items.filter{$0.representedObject != nil}
        guard items.count == 9, items.allSatisfy({$0.image != nil}) else {exit(31)}
        func item(_ theme:DeskTheme)->NSMenuItem {
            items.first { $0.representedObject as? String == theme.rawValue }!
        }
        func verify(_ theme:DeskTheme) async throws {
            let report=try await js(#"""
            (()=>{
              const root=document.documentElement;
              const css=getComputedStyle(root);
              const c=document.createElement('canvas').getContext('2d');
              const color=val=>{c.fillStyle=val;return c.fillStyle};
              return [root.dataset.theme,css.colorScheme,color(css.backgroundColor),color(getComputedStyle($('.detail')).backgroundColor),color(getComputedStyle($('#compareButton')).color)].join(',');
            })()
            """#)
            print("Theme",report)
            guard displayedTheme==theme,report.hasPrefix(theme.rawValue+",") else {exit(32)}
            if let appearance=theme.appearance {
                let mode=appearance.name == .aqua ? "light":"dark"
                guard front.appearance?.name==appearance.name,desk.appearance?.name==appearance.name,
                      report.hasPrefix(theme.rawValue+","+mode+",") else {exit(33)}
            }else if front.appearance != nil || desk.appearance != nil {exit(34)}
        }
        menuWillOpen(menu)
        self.menu(menu,willHighlight:item(.rose))
        try await verify(.rose)
        guard chosenTheme == .system && savedTheme == .system else {exit(35)}
        menuDidClose(menu)
        try await pause()
        try await verify(.system)
        for theme in DeskTheme.allCases where theme != .system {
            menuWillOpen(menu)
            let pick=item(theme)
            self.menu(menu,willHighlight:pick)
            menuDidClose(menu)
            guard NSApp.sendAction(pick.action!,to:pick.target,from:pick) else {exit(36)}
            try await capture("theme-"+theme.rawValue)
            try await verify(theme)
            let checked=makeThemeMenu().items.filter{$0.state == .on}
            guard chosenTheme==theme,savedTheme==theme,checked.count==1,
                  checked.first?.representedObject as? String==theme.rawValue,
                  !expanded && desk.isVisible else {exit(37)}
        }
        selectTheme(item(.system))
        try await verify(.system)
        print("THEME_PICKER_OK")
    }
    func checkThemeContinuity() async throws {
        let previous=defaults.string(forKey:"theme")
        defer {defaults.set(previous,forKey:"theme")}
        let menu=makeThemeMenu()
        func set(_ theme:DeskTheme) {
            selectTheme(menu.items.first{$0.representedObject as? String==theme.rawValue}!)
        }
        _=try await js("aiddHandbook.reset();choose('H');action({dim:'3'});action({phLock:''});window.testCanvas=$('article canvas');'ok'")
        set(.paper)
        try await capture("themeWindowPaper")
        set(.violet)
        try await capture("themeWindowViolet")
        let stable=try await js("testCanvas===$('article canvas')&&phLocked&&dim===3&&current==='H'?'ok':'changed'")
        guard stable=="ok" else {exit(38)}
        _=try await js("delete window.testCanvas;aiddHandbook.reset();choose('indole');browsing.group.category='环系';home();'ok'")
        set(.mint)
        try await capture("themeGuideMint")
        _=try await js("examples('phenol');'ok'")
        set(.ocean)
        try await capture("themeAtlasOcean")
        let mark=try await js("$('.structure [data-glow=phenol].lit') && $('#catalog .entry [data-glow=phenol].lit')?'ok':'missing'")
        guard mark=="ok" else {exit(39)}
        dockCard()
        try await pause()
        guard try await js("document.documentElement.dataset.theme")=="ocean",!expanded else {exit(40)}
        present()
        try await pause()
        guard try await js("document.documentElement.dataset.theme")=="ocean",expanded else {exit(41)}
        set(.system)
        _=try await js("aiddHandbook.reset();'ok'")
        print("THEME_PRESERVATION_OK")
    }
    func checkOrder() async throws {
        let nativeStyle:NSWindow.StyleMask=[.titled,.closable,.resizable,.miniaturizable]
        let desktopFlags:NSWindow.CollectionBehavior=[.stationary,.canJoinAllSpaces,.ignoresCycle,.fullScreenAuxiliary,.canJoinAllApplications]
        // AppKit may still be animating the newly reopened window.
        let controls:[NSWindow.ButtonType]=[.miniaturizeButton,.closeButton,.zoomButton]
        let ready={controls.allSatisfy{self.front.standardWindowButton($0)?.isEnabled == true}}
        NSApp.activate()
        front.makeKeyAndOrderFront(nil)
        front.makeMain()
        try await pause()
        print("Window status", "app active",NSApp.isActive,"key",front.isKeyWindow,"main",front.isMainWindow,
              "minimized",front.isMiniaturized,"space",front.isOnActiveSpace,"visible",front.isVisible)
        for _ in 0..<6 where !ready() {try await pause()}
        guard !(front is NSPanel), front.level == .normal, front.styleMask.isSuperset(of:nativeStyle),
              front.collectionBehavior.intersection(desktopFlags).isEmpty, NSApp.activationPolicy() == .regular,
              ready() else {
            print("Incorrect native behaviour",front.styleMask.rawValue,front.collectionBehavior.rawValue,front.level.rawValue,
                  "activation policy",NSApp.activationPolicy().rawValue,"controls",controls.map{front.standardWindowButton($0)?.isEnabled});exit(16)
        }
        let cover=NSWindow(contentRect: NSRect(x:front.frame.minX+35,y:front.frame.maxY-126,width:250,height:80),
                           styleMask:[.titled],backing:.buffered,defer:false)
        cover.title="普通窗口覆盖测试"
        cover.isReleasedWhenClosed=false
        defer {cover.orderOut(nil)}
        func checkCover(_ shouldCover: Bool) async throws {
            if shouldCover {cover.makeKeyAndOrderFront(nil)} else {present()}
            try await pause()
            let ids=NSWindow.windowNumbers(options:[])?.map(\.intValue) ?? []
            guard let c=ids.firstIndex(of:cover.windowNumber),let f=ids.firstIndex(of:front.windowNumber),
                  (c<f)==shouldCover, front.isVisible else {
                print("Incorrect order",ids,front.windowNumber,cover.windowNumber);exit(10)
            }
            print("normal window above lookup:", c<f,"lookup level:",front.level.rawValue)
        }
        try await checkCover(true)
        try await checkCover(false)
        try await checkCover(true)
        cover.orderOut(nil)
        present()
        front.performMiniaturize(nil)
        try await pause()
        try await pause()
        guard front.isMiniaturized && expanded else{print("Minimize failed");exit(17)}
        present()
        try await pause()
        try await pause()
        guard !front.isMiniaturized && front.isVisible && front.level == .normal else{exit(18)}
        print("NATIVE_WINDOW_OK")
    }
    func checkFonts(_ expected:Int) async throws {
        try await pause()
        let actual=try await js(#"""
        (()=>{
            const names=[...document.querySelectorAll('.entry .cn,.entry .symbol')];
            const valid=[...document.querySelectorAll('.entry')].every(e=>{
                const box=e.getBoundingClientRect();
                return [...e.children].every(c=>{
                    const x=c.getBoundingClientRect();
                    return x.left>=box.left && x.right<=box.right && x.top>=box.top && x.bottom<=box.bottom;
                });
            });
            return names.length===40 && valid && names.every(c=>getComputedStyle(c).fontSize===fontSize+'px')?String(fontSize):'clipped';
        })()
        """#)
        print("Text and fit check",actual)
        guard actual==String(expected) else {exit(11)}
        if expected==17 || expected==19 {
            // Use the same viewport for all tabs. Dispatch without the desktop click-to-open side effect.
            let tabs=try await js(#"""
            (()=>{
              const initial=aiddHandbook.state();
              const bounds=()=>all('.shelf-nav [data-tab]').flatMap(tab=>{
                const {x,y,width,height}=tab.getBoundingClientRect();
                return [x,y,width,height];
              });
              const base=bounds();
              try {
                for(const tab of ['group','drug','disease','aa']){
                  action({tab});
                  const actual=bounds();
                  if(base.length!==16||actual.length!==base.length||actual.some((n,i)=>Math.abs(n-base[i])>.5))
                    return JSON.stringify({tab,lifted,fontSize,base,actual});
                }
                return 'ok';
              } finally {
                aiddHandbook.restore(initial);aiddHandbook.display(lifted);remember();
              }
            })()
            """#)
            guard tabs=="ok" else {print("Tab geometry changed",tabs);exit(42)}
            print("TAB_BOUNDS_OK",expanded ? "window" : "desktop",expected)
        }
    }
    func deskClick(_ selector:String,command:Bool=false) async throws {
        // Wait for WKWebView to reflect the last desktop resize before hit-testing.
        for _ in 0..<10 {
            let sized=try await js("Math.abs(innerWidth-\(web.bounds.width))<1 && Math.abs(innerHeight-\(web.bounds.height))<1 ? 'yes' : 'no'")
            if !switching && !expanded && sized=="yes" {break}
            try await pause()
        }
        guard !expanded && !switching else {print("Desktop unavailable",selector,expanded,switching);exit(25)}
        let s=try await js("(()=>{const b=document.querySelector(\(selector)).getBoundingClientRect();return JSON.stringify([b.x+b.width/2,b.y+b.height/2])})()")
        let xy=try JSONDecoder().decode([Double].self,from:Data(s.utf8))
        surface.tap?(NSPoint(x:xy[0],y:xy[1]),command)
        try await pause()
        for _ in 0..<10 where switching {try await pause()}
    }
    func checkComparison() async throws {
        func expect(_ body:String) async throws {
            let report=try await js("(()=>{const click=s=>document.querySelector(s).click(),pick=k=>click('[data-key='+k+']'),keys=()=>Array.from(document.querySelectorAll('[data-residue]'),n=>n.dataset.residue).join('');"+body+"})()?'ok':'unexpected state'")
            guard report=="ok" else {print("FAIL", body);exit(14)}
        }
        try await expect(#"""
        click('#compareButton');pick('D');pick('N');
        return keys()==='DN'&&document.querySelectorAll('[data-rank]').length===2
          &&document.querySelector('[data-residue=N] .ratio').textContent==='—'
          &&document.querySelector('[data-residue=D] .ratio').textContent==='＞99.9%';
        """#)
        try await capture("pair")
        try await expect(#"""
        click('[data-layout=draw]');pick('H');pick('K');click('[data-compare=wide]');
        const slider=document.querySelector('#comparePH input');slider.value='2';slider.dispatchEvent(new Event('input',{bubbles:true}));
        return keys()==='DNHK'&&document.querySelector('[data-residue=D] .compare-pic').dataset.view==='D:2'
          &&document.querySelector('[data-residue=H] .compare-pic').dataset.view==='H2:2';
        """#)
        try await capture("wide")
        try await expect(#"""
        click('[data-dim="3"]');click('[data-item=N]');
        return keys()==='DHK'&&document.querySelectorAll('canvas').length===3;
        """#)
        try await capture("wide3d")
        try await expect(#"""
        click('[data-compare=wide]');pick('D');pick('K');
        if(keys()!=='H')return false;
        click('[data-compare=clear]');click('[data-dim="2"]');
        if(keys()!=='')return false;
        for(const k of groups.aa)pick(k);
        return keys()===groups.aa.join('') && document.querySelectorAll('[data-rank]').length===20;
        """#)
        try await expect(#"""
        click('#compareButton');pick('L');
        document.querySelector('[data-key=I]').dispatchEvent(new MouseEvent('click',{metaKey:true,bubbles:true}));
        return keys()==='LI';
        """#)
        try await expect(#"""
        click('[data-tab=drug]');if(comparison.enabled||keys()!=='')return false;
        aiddHandbook.reset();pick('D');
        return document.querySelector('article output').textContent==='pH 7.4';
        """#)
        try await pause()
        dockCard()
        try await pause()
        try await deskClick(#"'[data-key="E"]'"#,command:true)
        try await expect("return keys()==='DE';")
        try await capture("cmdPair")
        try await expect("click('#compareButton');return !comparison.enabled;")
        position(front,size:front.minSize,corner:topLeft(front))
        try await expect(#"""
        click('[data-size="2"]');click('[data-section=extra]');
        return groups.extra.length===35&&all('.entry').length===15
          &&all('nav button').length===4&&$('[data-tab=aa]').getAttribute('aria-pressed')==='true'
          &&aiddHandbook.state().page==='extra'&&aiddHandbook.state().current==='orn'&&fontSize===19;
        """#)
        try await capture("extra")
        try await expect(#"""
        for(const f of Object.keys(families)){
          click('[data-family='+f+']');
          for(const size of [19,17,15]){
            fontSize=size;updateTextSize();
            if(!all('.entry').every(e=>[...e.children].every(c=>c.offsetWidth<=e.clientWidth&&c.scrollWidth<=e.clientWidth&&e.scrollHeight<=e.clientHeight+1)))return false;
          }
        }
        fontSize=19;updateTextSize();click('[data-family=peptide]');click('[data-layout=draw]');pick('hyp');return true;
        """#)
        try await capture("peptideDraw")
        try await expect("click('[data-family=mirror]');pick('dth');return all('.entry svg').length===12;")
        try await capture("mirrorDraw")
        try await expect(#"""
        for(const k of groups.extra){
          finder.value=records[k].tri;search();
          if(current!==k||!$('[data-key='+k+']')||!result.querySelector('.structure svg')||!result.querySelector('a[href$="'+records[k].cid+'"]'))return false;
          click('[data-dim="3"]');if(!result.querySelector('canvas'))return false;
          click('[data-dim="2"]');
        }
        click('[data-family=modified]');pick('f4cn');
        return all('.entry svg').length===8 && result.textContent.includes('4-CN-Phe');
        """#)
        try await capture("extraDraw")
        try await expect(#"""
        click('[data-compare=parent]');
        if(keys()!=='Ff4cn'||!$('#comparePH').hidden)return false;
        click('[data-section=aa]');pick('Y');click('[data-section=extra]');pick('aib');click('[data-compare=wide]');
        return keys()==='Ff4cnYaib'&&!$('#comparePH').hidden&&all('.compare-pic svg').length===4;
        """#)
        try await capture("extraWide")
        try await expect(#"""
        click('[data-dim="3"]');
        return all('.compare-pic canvas').length===4 && !result.textContent.includes('NaN');
        """#)
        try await capture("extra3d")
        try await expect(#"""
        click('[data-dim="2"]');click('[data-compare=wide]');click('[data-compare=clear]');
        for(const [f,items] of Object.entries(families)){
          click('[data-family='+f+']');for(const k of items)pick(k);
        }
        click('[data-section=aa]');for(const k of groups.aa)pick(k);
        if(keys()!==Object.values(families).flat().concat(groups.aa).join('')||all('[data-residue]').length!==55)return false;
        click('#compareButton');click('[data-section=extra]');click('[data-family=modified]');click('[data-layout=codes]');pick('f4f');
        click('[data-compare=parent]');return keys()==='Ff4f';
        """#)
        try await capture("extraPair")
        try await expect(#"""
        pick('f4f');pick('f4br');
        if(!all('.compare-card dl div').every(d=>d.scrollWidth<=d.clientWidth))return false;
        pick('f4br');pick('f4f');return keys()==='Ff4f';
        """#)
        try await expect("click('#compareButton');if(current!=='f4f'||comparison.enabled)return false;click('[data-family=mirror]');return all('.entry').length===12;")
        try await pause()
        dockCard()
        try await capture("extraCard")
        try await deskClick(#"'[data-key="dal"]'"#)
        try await expect("if(current!=='dal')return false;aiddHandbook.reset();return current==='H';")
        print("COMPARE_TEST_OK")
    }
    func checkPHLock() async throws {
        let controls = #"""
        (()=>{
          const click=s=>$(s).click(), pick=k=>click('[data-key='+k+']');
          const bar=()=>$(comparison.enabled?'#comparePH':'article .valuebar');
          const lock=()=>bar().querySelector('button[data-ph-lock]');
          const adjust=value=>{
            const input=bar().querySelector('input');
            input.value=value;
            for(const name of ['input','change'])input.dispatchEvent(new Event(name,{bubbles:true}));
          };
          const matches=(value,locked)=>{
            const currentState=aiddHandbook.state(),row=bar();
            return ph===value&&phLocked===locked&&currentState.ph===value&&currentState.phLocked===locked
              &&!row.hidden&&+row.querySelector('input').value===value
              &&row.querySelector('output').textContent==='pH '+value.toFixed(1)
              &&lock().getAttribute('aria-pressed')===String(locked)
              &&row.scrollWidth<=row.clientWidth+1;
          };
          const restore=s=>{aiddHandbook.restore(s);aiddHandbook.display(true)};
        """#
        func expect(_ body:String) async throws {
            let report=try await js(controls+body+"})()?'ok':JSON.stringify([current,ph,phLocked,aiddHandbook.state()])")
            guard report=="ok" else {print("FAIL pH",body,report);exit(20)}
        }
        func reopen() async throws {
            dockCard()
            try await pause()
            guard !expanded && desk.isVisible else {exit(21)}
            present()
            try await pause()
            guard expanded && front.isVisible else {exit(22)}
        }
        try await expect(#"""
        restore({current:'H',ph:6.1});
        if(!matches(7.4,false))return false;
        adjust(5.6);
        click('[data-dim="3"]');click('[data-dim="2"]');
        return matches(5.6,false)&&$('.structure').dataset.view==='H2:2';
        """#)
        try await capture("phUnlocked")
        guard prefs["phLocked"] as? Bool != true, (prefs["ph"] as? Double ?? 7.4)==7.4 else {
            print("Temporary pH persisted");exit(23)
        }
        try await reopen()
        try await expect(#"""
        if(!matches(7.4,false)||$('.structure').dataset.view!=='H:2')return false;
        adjust(5.6);pick('D');pick('H');
        if(!matches(7.4,false))return false;
        adjust(5.6);restore(aiddHandbook.state());
        if(!matches(7.4,false))return false;
        adjust(5.6);lock().click();
        return matches(5.6,true);
        """#)
        try await capture("phLocked")
        guard prefs["phLocked"] as? Bool == true, prefs["ph"] as? Double == 5.6 else {
            print("Locked pH not persisted");exit(24)
        }
        let serialized=try PropertyListSerialization.data(fromPropertyList:prefs,format:.binary,options:0)
        let restored=try PropertyListSerialization.propertyList(from:serialized,format:nil)
        let json=String(decoding:try JSONSerialization.data(withJSONObject:restored),as:UTF8.self)
        try await expect("restore("+json+");return matches(5.6,true);")
        try await expect(#"""
        adjust(5.2);pick('E');
        if(!matches(5.2,true))return false;
        pick('H');click('article [data-jump=imi]');click('#goBack');
        if(!matches(5.2,true))return false;
        const snapshot=aiddHandbook.state();
        restore({current:'H'});restore(snapshot);
        return matches(5.2,true)&&$('.structure').dataset.view==='H2:2';
        """#)
        try await reopen()
        try await expect(#"""
        if(!matches(5.2,true))return false;
        click('#compareButton');pick('D');pick('H');
        if(!matches(5.2,true))return false;
        adjust(6.0);pick('K');pick('K');
        return matches(6.0,true)&&$('[data-residue=H] .compare-pic').dataset.view==='H2:2';
        """#)
        try await capture("phCompare")
        try await expect(#"""
        lock().click();if(!matches(6.0,false))return false;
        adjust(5.4);pick('K');pick('K');
        if(!matches(5.4,false))return false;
        click('#compareButton');pick('H');
        if(!matches(7.4,false))return false;
        adjust(6.3);lock().click();lock().click();
        if(!matches(6.3,false))return false;
        pick('H');return matches(7.4,false);
        """#)
        _=try await js("aiddHandbook.reset();'ok'")
        print("PH_LOCK_OK")
    }
    func checkHandbook() async throws {
        func expect(_ body:String) async throws {
            let report=try await js("(()=>{const click=s=>$(s).click(),path=s=>{const p=$(s),b=p.getBoundingClientRect(),q=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);if(q!==p)throw Error('obstructed '+s);p.dispatchEvent(new MouseEvent('click',{bubbles:true}))};"+body+"})()?'ok':'unexpected state'")
            guard report=="ok" else {print("FAIL", body);exit(15)}
        }
        try await expect(#"""
        aiddHandbook.reset();action({layout:'draw'});choose('H','94');
        return groups.group.length===50&&groups.drug.length===Object.keys(chemistry.atlas).length&&all('.structure .hotspot').length>0;
        """#)
        try await expect(#"""
        for(const key of Object.keys(chemistry.groupsByResidue)){
          drawStructure($('.structure'),key);
          for(const path of all('.structure .hotspot')){
            const b=path.getBoundingClientRect();
            const points=[.5,.25,.75,.1,.9];
            const reachable=points.some(x=>points.some(y=>document.elementFromPoint(b.left+x*b.width,b.top+y*b.height)===path));
            if(!reachable)throw Error('unreachable '+key+' '+path.getAttribute('aria-label'));
          }
        }
        renderMolecule();return current==='H';
        """#)
        print("RESIDUE_HIT_TEST_OK")
        try await capture("aaLinks")
        try await expect(#"""
        path('.structure [data-group=imi]');
        return current==='imi'&&!alt&&!$('#goBack').hidden&&$('.structure .lit')&&$('#catalog.group')&&all('#catalog .entry').length===groups.group.length;
        """#)
        try await capture("guide")
        try await expect(#"""
        const category=$('#category');category.value='环系';category.dispatchEvent(new Event('change'));
        click('[data-key=indole]');
        return current==='indole'&&all('#catalog .entry').length===groups.group.filter(k=>categoryOf(records[k])==='环系').length
          &&all('#catalog [data-glow]').every(path=>getComputedStyle(path).display==='none')
          &&parseFloat(getComputedStyle($('.structure .lit')).opacity)<0.2;
        """#)
        try await capture("rings")
        try await expect(#"""
        document.documentElement.style.colorScheme='light';return true;
        """#)
        try await capture("ringsLight")
        try await expect(#"""
        document.documentElement.style.colorScheme='';click('[data-browse=clear]');choose('imi');
        return current==='imi'&&!$('#goBack').hidden;
        """#)
        try await expect(#"""
        click('.neighbors [data-examples=imi]');
        return browsing.drug.motif==='imi'&&all('#catalog .entry').length===examplesFor('imi').length&&$('.structure [data-glow=imi].lit');
        """#)
        try await capture("gallery")
        try await expect(#"""
        if(!$('#catalog .entry [data-glow=imi].lit'))return false;
        const k=current; click('#star');
        if(!aiddHandbook.state().saved.includes(k))return false;
        list.scrollTop=list.scrollHeight;all('#catalog .entry').at(-1).click();if(k===current)return false;
        click('#onlySaved');if(current!==k||all('.entry').length!==1)return false;
        click('#star');if(saved.size||!result.hidden||!$('.empty-list')||list.scrollTop!==0)return false;
        click('[data-browse=clear]');click('#goBack');if(current!=='imi')return false;
        click('#goBack');if(current!=='H'||number!=='94')return false;
        path('#catalog [data-key=Y] [data-group=phenol]');
        if(current!=='phenol')return false;
        click('[data-item=rx1983]');if(current!=='rx1983'||!$('.structure [data-glow=phenol].lit'))return false;
        click('#goBack');click('#goBack');if(current!=='Y')return false;
        choose('E');path('.structure [data-group=coo]');
        if(!alt||current!=='coo')return false;
        click('#goBack');action({key:'H'},true);ph=5.6;renderMolecule();action({compare:'wide'});
        path('[data-residue=H] [data-group=imi]');
        if(current!=='imi'||!alt||comparison.enabled)return false;
        click('.neighbors [data-examples=imi]');click('#goBack');click('#goBack');
        return comparison.wide&&comparison.keys.join('')==='EH'&&ph===7.4
          &&+$('#comparePH input').value===7.4&&all('.compare-card').length===2;
        """#)
        try await expect(#"""
        aiddHandbook.reset();click('[data-tab=drug]');click('#rxMode');
        const drug=records[current];if(current!=='rx2244'||!drug.groups.includes('ester'))return false;
        const pick=$('#category');pick.value=drug.category;pick.dispatchEvent(new Event('change'));
        if(!all('.entry').every(b=>records[b.dataset.key].category===drug.category))return false;
        click('[data-browse=clear]');finder.value='他汀';search();
        if(!all('.entry').every(b=>records[b.dataset.key].cn.includes('他汀'))||all('.entry').length<2)return false;
        finder.value='2244';search();if(current!=='rx2244')return false;
        click('#star');const state=aiddHandbook.state();saved.clear();aiddHandbook.restore(state);aiddHandbook.display(true);
        if(!saved.has('rx2244'))return false;click('#star');return saved.size===0;
        """#)
        try await capture("aspirin")
        try await expect(#"""
        click('#expandFigure');
        const phenyl=$('[data-mark=phenyl]');
        phenyl.dispatchEvent(new MouseEvent('pointerover',{bubbles:true}));
        if(!$('.structure [data-glow=phenyl].lit')||$('.plate').getBoundingClientRect().width<440)return false;
        click('[data-jump=phenyl]');if(inspecting||current!=='phenyl')return false;
        click('#goBack');if(!inspecting||!aiddHandbook.collapseFigure())return false;
        const group=$('#motif');group.value='phenol';group.dispatchEvent(new Event('change'));
        return all('.entry').length===examplesFor('phenol').length&&all('.entry').every(el=>records[el.dataset.key].groups.includes('phenol'));
        """#)
        try await capture("phenol")
        try await expect(#"""
        if(!$('#catalog .entry [data-glow=phenol].lit'))return false;
        click('[data-browse=clear]');choose('sti');click('#expandFigure');
        return $('#expandFigure').getAttribute('aria-pressed')==='true'&&$('.structure').clientHeight>430;
        """#)
        try await capture("largeDiagram")
        try await expect("click('.close-figure');return !inspecting;")
        try await expect(#"""
        for(const k of [...groups.group,...groups.drug]){
          const r=records[k];current=k;alt=false;dim=2;detail();
          if(!$('.structure svg')||!chemistry.models[k]||result.textContent.includes('undefined'))throw Error(k);
          if(r.kind==='drug'&&(!Array.isArray(r.groups)||!r.family||!r.groups.every(g=>records[g].examples.includes(k)&&result.querySelector('[data-glow="'+g+'"]'))))throw Error(k);
          if(r.kind==='group'&&(!r.examples.length||!$('.structure .lit')||r.related.some(k=>!records[k])))throw Error(k);
          if(r.models){alt=true;detail();if(!$('.structure svg'))throw Error(k)}
        }
        aiddHandbook.reset();choose('rx19649');action({dim:'3'});
        return !!result.querySelector('canvas');
        """#)
        try await capture("atlas3d")
        try await expect("click('#expandFigure');return inspecting;")
        try await capture("large3D")
        _=try await js("aiddHandbook.reset();choose('Y');'ok'")
        try await expect(#"""
        $('.structure [data-group=phenol]').dispatchEvent(new MouseEvent('pointerover',{bubbles:true}));
        return !!$('.structure [data-group=phenol].lit');
        """#)
        try await capture("tyrosine")
        try await expect("path('.structure [data-group=phenol]');return current==='phenol'&&examplesFor('phenol').length>=16;")
        try await capture("phenolGuide")
        _=try await js("document.documentElement.style.colorScheme='light';examples('phenol');'ok'")
        try await capture("daylight")
        _=try await js("document.documentElement.style.colorScheme='';browsing.drug=blankFilters();'ok'")
        _=try await js("action({dim:'2'});choose('rx2244');'ok'")
        dockCard()
        try await capture("atlasCard")
        try await deskClick(#"'[data-key="rx1983"]'"#)
        try await expect("if(current!=='rx1983')return false;aiddHandbook.reset();choose('H');action({layout:'draw'});return true;")
        dockCard()
        try await pause()
        try await deskClick(#"'[data-key="H"] [data-group="imi"]'"#)
        try await expect("if(current!=='imi')return false;aiddHandbook.reset();action({layout:'draw'});return true;")
        print("HANDBOOK_ATLAS_OK")
    }
    func checkBranches() async throws {
        // Tap the actual controls, including the sidebar arrows, independently of the grid.
        let probe = #"""
        mode=>{
          const click=s=>{const b=$(s);if(!b||!b.clientWidth)throw Error('Missing control '+s);b.click()};
          const node=(parent,name)=>parent.children.find(n=>n.title===name);
          const drugs=mode==='drug';
          const root=drugs?rxRoot:dxRoot,section=node(root,drugs?'抗感染药物':'感染性疾病');
          const parent=node(section,drugs?'抗细菌药物':'细菌感染');
          const other=node(section,drugs?'抗病毒药物':'病毒感染');
          const sub=drugs?node(parent,'β-内酰胺类'):topicNodes.uti;
          const go=n=>click('#tree [data-node="'+n.id+'"]');
          const toggle=n=>click('#tree [data-fold="'+n.id+'"]');
          const opened=()=>all('#tree .twist[aria-expanded=true]').map(b=>directories[b.dataset.fold].title);
          const reports=[];
          function expect(name,focus,branch){
            const expected=branch.path.slice(1).map(i=>directories[i].title);
            const actual=opened();
            if(dirNode()!==focus||actual.join('/')!==expected.join('/'))
              reports.push([name,dirNode().title,actual.join('/')]);
          }
          const tab=()=>click('[data-tab='+mode+']');
          aiddHandbook.reset();tab();go(section);go(parent);go(sub);
          if(drugs){go(node(sub,'头孢菌素类'));click('#sheet [data-chart]')}
          else click('#sheet .learn summary');
          toggle(parent);toggle(parent);
          expect('reopen',parent,parent);
          if($('.lnPath,.learn[open]')||!$('#sheet .dirCard'))reports.push(['old detail still visible']);
          return JSON.stringify(reports);
        }
        """#
        for mode in ["drug","disease"] {
            let report=try await js("(\(probe))('\(mode)')")
            print("REOPEN",mode,report)
            try await capture(mode+"Reopen")
            guard report=="[]" else {exit(55)}
            let paths=try await js(#"""
              (()=>{
                const click=s=>{const b=$(s);if(!b||!b.clientWidth)throw Error('Missing '+s);b.click()};
                const parent=dirNode(),section=parent.parent,root=dirRoot(),drugs=root===rxRoot;
                const other=section.children.find(n=>n.title===(drugs?'抗病毒药物':'病毒感染'));
                const go=n=>click('#tree [data-node="'+n.id+'"]');
                const fold=n=>click('#tree [data-fold="'+n.id+'"]');
                const sub=drugs?parent.children.find(n=>n.title==='β-内酰胺类'):topicNodes.uti;
                const clean=n=>dirNode()===n&&all('#tree .twist[aria-expanded=true]').length===n.path.length-1&&
                  !!$('#sheet .dirCard')&&!$('.lnPath,.learn[open]')&&!directory.spectrum;
                click('#goBack');
                if(drugs?!$('.lnPath'):!$('.learn[open]'))return 'explicit back';
                click('#crumbs [data-node="'+parent.id+'"]');
                if(!clean(parent))return 'breadcrumbs';
                go(sub);go(other);go(parent);
                if(!clean(parent))return 'sibling by name';
                go(sub);fold(other);fold(parent);
                if(!clean(parent))return 'sibling by arrow';
                click('#sheet [data-lens=spectrum]');fold(parent);fold(parent);
                if(!clean(parent))return 'spectrum';
                const label=n=>'#tree [data-node="'+n.id+'"]';
                const state=(n,open)=>$(label(n))?.ariaExpanded===String(open)&&
                  $('#tree [data-fold="'+n.id+'"]')?.ariaExpanded===String(open)&&
                  !!$(label(n.children[0]))===open;
                const depth=trail.length;
                click(label(parent)+' span');
                if(!state(parent,false)||dirNode()!==parent)return 'name collapse';
                click(label(parent)+' small');
                if(!state(parent,true)||!clean(parent)||trail.length!==depth)return 'count reopen';
                fold(parent);go(parent);
                if(!state(parent,true)||!clean(parent))return 'arrow then name';
                go(parent);fold(parent);
                if(!state(parent,true)||!clean(parent))return 'name then arrow';
                go(sub);
                if(!drugs&&($(label(sub)).hasAttribute('aria-expanded')||!$('.learn')))return 'leaf';
                if(drugs)go(sub.children[0]);else click('#sheet .learn summary');
                go(section);
                if(dirNode()!==section||!state(section,false)||!$('#sheet .dirCard'))return 'close ancestor';
                go(section);
                if(!clean(section)||!state(parent,false))return 'reopen ancestor';
                go(parent);go(sub);click('[data-tab='+root.kind+']');
                return clean(root)&&$('#tree').scrollTop===0?'ok':'root';
              })()
            """#)
            guard paths=="ok" else {print("Directory failure",mode,paths);exit(55)}
        }
        _=try await js("aiddHandbook.reset();'ok'")
        print("BRANCH_RESET_OK")
    }

    func checkAtlasStudy() async throws {
        try await checkBranches()
        func verify(_ body:String) async throws {
            let res=try await js(#"""
            (()=>{
              const click=s=>{const b=$(s); if(!b||b.disabled)throw Error('missing or disabled '+s); b.click()};
              const change=(s,v)=>{const b=$(s);b.value=v;if(b.value!==v)throw Error('missing option '+v); b.dispatchEvent(new Event('change'))};
              const tab=t=>click('[data-tab='+t+']');
              const pick=k=>click('[data-key='+k+']');
              const key=n=>groups.drug.find(k=>records[k].en.toLowerCase()===n);
              const fits=()=>all('.shelf-nav,.rxNav,#browseTools,.rxLine,.tools,article,.rxCompareBar,.rxSections').every(el=>!el.clientWidth||el.scrollWidth<=el.clientWidth+2);
            """#+body+"})()?'ok':'fail'")
            guard res=="ok" else {print("FAIL RX",body);exit(53)}
        }
        try await verify(#"""
        aiddHandbook.restore({current:'H'});aiddHandbook.display(true);tab('drug');
        if(recentDrugs.length||$('.recentStrip')||all('#sheet .indexRows button').length!==groups.drug.length)return false;
        const jump=all('#sheet [data-letter]').find(b=>b.textContent==='Y');jump.click();
        const top=$('#sheet .indexRows').scrollTop;
        if(top<500)return false;
        click('.moreNames');
        if(Math.abs($('#lookupResults .indexRows').scrollTop-top)>2)return false;
        click('#lookupResults [data-name-order=en]');click('#lookupResults [data-name-order=pinyin]');
        const input=$('#lookupInput');
        input.value='ymtn';input.dispatchEvent(new Event('input'));
        if(recentDrugs.length||all('#lookupResults [data-lookup-drug]').length!==1)return false;
        input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));
        if(current!=='sti'||!$('#drugLookup').hidden||recentDrugs.join()!=='sti')return false;
        click('#goBack');
        if(dirNode()!==rxRoot||!$('.recentStrip [data-lookup-drug=sti]'))return false;
        click('#rxMode');pick('azm');pick('rx2244');pick('ibu');
        if(recentDrugs.join()!=='ibu,rx2244,azm,sti')return false;
        click('[data-cart=sti]');click('[data-cart=sti]');
        finder.value='blf';search();
        if(recentDrugs.join()!=='ibu,rx2244,azm,sti')return false;
        finder.value='ymtn';search();tab('aa');tab('drug');
        const s=settings();aiddHandbook.restore(s);aiddHandbook.display(true);
        return recentDrugs.join()==='sti,ibu,rx2244,azm'&&$('.recentStrip [data-lookup-drug]').dataset.lookupDrug==='sti'&&fits();
        """#)
        try await capture("drugNames")
        try await verify(#"""
        click('.recentStrip [data-lookup-drug=sti]');
        if(current!=='sti'||!$('.pocketToggle'))return false;
        click('#lookupButton');
        return !$('#drugLookup').hidden&&all('#lookupResults [data-forget]').length===4;
        """#)
        try await capture("drugHistory")
        try await verify(#"""
        click('[data-forget=ibu]');
        if(recentDrugs.includes('ibu')||!aiddHandbook.collapseFigure()||!$('#drugLookup').hidden)return false;
        click('#goBack');
        if(dirNode()!==rxRoot||$('.recentStrip [data-lookup-drug=ibu]'))return false;
        click('.recentStrip [data-lookup=recent]');click('#clearRecent');
        if(recentDrugs.length!==3)return false;
        click('#clearRecent');click('[data-index-close]');
        if($('.recentStrip')||settings().recentDrugs.length)return false;
        finder.value='ymtn';search();
        if(recentDrugs.length)return false;
        finder.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));
        if(current!=='sti'||recentDrugs.join()!=='sti')return false;
        aiddHandbook.restore({current:'H'});aiddHandbook.display(true);return true;
        """#)
        print("DRUG_HISTORY_OK")
        try await verify(#"""
        aiddHandbook.reset();tab('disease');
        if(groups.drug.length!==Object.keys(chemistry.atlas).length||diseaseList.length!==73||byTarget.size<50||!fits())return false;
        if($('#tree').clientWidth<160||!$('#sheet .dirCard'))return false;
        return true;
        """#)
        try await capture("diseaseRoot")
        try await verify(#"""
        if(directories.filter(d=>d.kind==='family').flatMap(n=>n.keys).length!==groups.drug.length)return false;
        if(directories.filter(d=>d.kind==='branch').length!==31)return false;
        const initial=directory;
        for(const n of Object.values(topicNodes)){
          directory=newPath(n);
          const text=studyTopic(n);
          if(!n.keys.length||!n.notes.refs?.length||text.includes('undefined')||text.includes('null'))throw Error(n.title);
        }
        directory=initial;
        click('#treeToggle');if($('#tree').clientWidth)return false;
        click('#treeToggle');if(!$('#tree').clientWidth)return false;
        click('#tree [data-fold]');if(!$('#tree .twist[aria-expanded=true]'))return false;
        click('#tree [data-fold]');return true;
        """#)
        try await verify(#"""
        const step=title=>all('#sheet .dirCard').find(b=>b.querySelector('b').textContent===title).click();
        step('肿瘤');step('肺部肿瘤');step('非小细胞肺癌');
        return dirNode().topic.id==='nsclc'&&$('#sheet').textContent.includes('EGFR')&&all('.sample').length>5&&fits();
        """#)
        try await capture("diseaseIndex")
        try await verify(#"""
        click('#sheet [data-lens][data-value=EGFR]');click('.learn summary');
        if(!all('.sample').length||!all('.sample [data-open]').every(b=>profile[b.dataset.open].targets.includes('EGFR')))return false;
        click('.sample [data-cart]');click('.sample [data-open]');
        if(directory||!$('.book-title')||!catalogue('drug').every(k=>profile[k].targets.includes('EGFR')))return false;
        if(!$('#rxBrowser').hidden||!$('#browseTools').hidden||$('#scopeBar').hidden)return false;
        return !!$('#scopeBar')&&fits();
        """#)
        try await capture("inContext")
        try await verify(#"""
        click('#scopeBar button');
        return dirNode().topic.id==='nsclc'&&directory.target==='EGFR'&&$('.learn').open&&!$('#tray').hidden;
        """#)
        try await capture("diseaseNotes")
        try await verify(#"""
        tab('drug');click('[data-dir=series]');
        return all('.seriesCard').length===8&&fits();
        """#)
        try await capture("series")
        try await verify(#"""
        for(let i=0;i<8;i++){
          all('.seriesCard')[i].click();
          if(!$('.lnLink')||!$('.lnPath')||all('.lnVisit').length!==dirNode().keys.length||$('#sheet').scrollWidth>$('#sheet').clientWidth+2)throw Error(dirNode().title);
          click('#goBack');if(!directory.series)return false;
        }
        click('#goBack');
        const step=title=>all('#sheet .dirCard').find(b=>b.querySelector('b').textContent===title).click();
        step('抗感染药物');step('抗细菌药物');step('β-内酰胺类');step('头孢菌素类');
        click('.sample [data-cart]');
        return trayKeys.size===2&&dirNode().keys.length===26&&!!$('.genLine')&&fits();
        """#)
        try await capture("familyStudy")
        try await verify(#"""
        click('[data-chart]');return all('.lnPath [data-open]').length===4&&all('.lnVisit').length===26&&fits();
        """#)
        try await capture("lineage")
        try await verify(#"""
        click('[data-batch=gen]');
        if(rxPick.keys.length!==4||new Set(rxPick.keys.map(k=>profile[k].generation)).size!==4||!rxPick.batch||trayKeys.size!==2)return false;
        click('[data-rx-pick=toggle]');if(!directory.chart||trayKeys.size!==2)return false;
        click('[data-batch=family]');if(rxPick.keys.length!==26||!$('.rxTable'))return false;
        click('[data-rx-pick=toggle]');click('.lnVisit');if(!$('.book-title'))return false;
        click('#goBack');click('#goBack');if(directory.chart)return false;
        click('[data-cart-op=start]');if(rxPick.keys.length!==2||rxPick.batch)return false;
        click('[data-rx-pick=toggle]');click('[data-cart-op=clear]');
        click('.genLine button:nth-child(4)');
        return dirNode().title==='第三代'&&all('.sample [data-open]').every(b=>profile[b.dataset.open].generation==='第三代');
        """#)
        position(front,size:front.minSize,corner:topLeft(front))
        try await pause()
        try await verify(#"""
        if($('#tree').clientWidth||dirNode().title!=='第三代'||!fits())return false;
        tab('disease');return !!$('#sheet .dirCard')&&!$('#tree').clientWidth;
        """#)
        try await capture("narrowDisease")
        position(front,size:frontSize,corner:topLeft(front))
        try await pause()
        try await verify(#"""
        tab('drug');click('#rxMode');change('#category','抗菌');change('#rxFamily','头孢菌素类');click('#moreFilters');
        if($('#generation').hidden||!$('#spectrum button'))return false;
        change('#generation','第三代');
        if(!all('.entry').every(n=>profile[n.dataset.key].generation==='第三代'))return false;
        click('#spectrum button');
        if(!catalogue('drug').every(k=>profile[k].spectrum.includes(browsing.drug.spectrum[0])))return false;
        click('#spectrum button[aria-pressed=true]');change('#generation','');click('#rxOrder');
        return all('.genHeading').length>=4&&fits();
        """#)
        try await capture("generations")
        try await verify(#"""
        for(const name of ['cephalexin','cefuroxime','cefixime'])click('#catalog [data-cart='+key(name)+']');
        click('[data-cart-op=start]');
        if(rxPick.keys.length!==3||all('.rxCompareCard').length!==3||!$('.rxCmpDiagram [data-glow=delta]'))return false;
        click('[data-rx-pick=changes]');
        return rxPick.wide&&rxUI.changes&&!$('.rxCards').textContent.includes('药物家族')&&fits();
        """#)
        try await capture("rxCompareCards")
        try await verify(#"""
        click('[data-rx-pick=table]');click('[data-rx-pick=changes]');
        if(!$('.rxTable table').textContent.includes('药物家族')||!fits())return false;
        click('[data-rx-pick=align]');if($('.rxCmpDiagram [data-glow=delta]'))return false;
        click('[data-rx-pick=align]');return !!$('.rxCmpDiagram [data-glow=delta]');
        """#)
        try await capture("rxCompareTable")
        try await verify(#"""
        click('[data-rx-pick=visit]');if(rxPick.on||!$('.book-title'))return false;
        click('#goBack');if(!rxPick.wide||rxPick.keys.length!==3)return false;
        click('[data-rx-pick=toggle]');tab('aa');
        finder.value='尿路感染';search();if(dirNode()?.topic?.id!=='uti')return false;
        finder.value='MW < 300';search();
        if(!all('.sample').length||!all('.sample [data-open]').every(b=>+chemistry.info[b.dataset.open][1]<300))return false;
        tab('drug');click('#rxMode');choose('sti');click('[data-rx-section=临床]');
        return !$('.rxSection:not([hidden]) .effectTags')&&!!$('.rxSection:not([hidden]) a[href*="dailymed.nlm.nih.gov/"]')&&fits();
        """#)
        try await capture("rxClinical")
        try await verify(#"""
        click('[data-rx-section=药代]');pick('rx2244');if(rxUI.section!=='药代')return false;
        click('#layoutSwitcher');const s=aiddHandbook.state();aiddHandbook.restore(s);aiddHandbook.display(true);
        if(all('.rxSection:not([hidden])').length!==4)return false;
        click('#layoutSwitcher');click('[data-rx-section=概览]');finder.value='2HYY';search();
        if(current!=='sti')return false;
        click('.pocketToggle');
        return $('.pocketInfo').textContent.includes('2HYY')&&!!$('.residueContacts [data-jump]')&&fits();
        """#)
        try await capture("rxProtein")
        try await verify(#"""
        const view=$('.pocketScene'),canvas=$('.plate canvas');
        if(!view||view.dataset.range!=='full'||!canvas||view.scene.state.ribbon?.total!==1054)return false;
        const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
        let painted=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i])painted++;
        if(painted<8000||all('.pairs .pair').length!==15)return false;
        click('[data-chain="A"]');
        return view.scene.state.ribbon.chain==='A'&&!!$('.pair.hbond')&&!!$('.pair.hydrophobic');
        """#)
        try await capture("rxProteinChain")
        try await verify(#"""
        const canvas=$('.plate canvas'),view=$('.pocketScene');
        canvas.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp'}));
        canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:-60}));
        click('[data-reset-camera]');click('[data-overview="0"]');
        if(view.dataset.range!=='local'||view.scene.state.mode!==3)return false;
        click('[data-type="hbond"]');
        if(all('.pair:not([hidden])').length!==4)return false;
        click('.pair.hbond');
        return !!$('.pair.pinned')&&view.scene.state.pin?.[0]==='hbond'&&fits();
        """#)
        try await capture("rxBonds")
        try await verify(#"""
        click('[data-type="hydrophobic"]');
        if(all('.pair:not([hidden])').length!==11||$('.pair.pinned'))return false;
        click('[data-type="all"]');click('[data-overview="1"]');
        if($('.pocketScene').scene.state.ribbon.chain!=='A')return false;
        click('[data-overview="0"]');
        return !!$('.complexKey .hydrophobic')&&!!$('.complexKey .hbond');
        """#)
        try await capture("rxInteractions")
        for _ in 0..<8 {
            _=try await js("$('.pocketScene canvas').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}));'ok'")
            try await Task.sleep(nanoseconds:65_000_000)
        }
        try await capture("rxRotated")
        try await verify(#"""
        click('[data-reset-camera]');
        click('[data-scene="0"]');return true;
        """#)
        try await capture("rxPocket")
        try await verify(#"""
        const b=$('.residueContacts [data-contact]'),canvas=$('.plate canvas');
        if(!b||!b.dataset.siteNumber||!inspecting||!canvas||all('.residueContacts .inView').length!==4)return false;
        if(canvas.clientHeight<270||canvas.width<canvas.clientWidth)return false;
        const controls=$('.pocketTools');
        if(controls.scrollWidth>controls.clientWidth+1)return false;
        click('[data-scene="1"]');
        if(all('.residueContacts .inView').length!==23)return false;
        click('[data-labels]');if($('[data-labels]').getAttribute('aria-pressed')!=='false')return false;
        click('[data-labels]');click('[data-scene="2"]');
        canvas.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft'}));
        canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:-90}));
        click('[data-reset-camera]');
        b.dispatchEvent(new MouseEvent('pointerenter'));
        return b.classList.contains('nearby')&&canvas===$('.plate canvas');
        """#)
        try await capture("rxPocketSurface")
        try await verify(#"""
        const b=$('.residueContacts [data-contact]');
        b.dispatchEvent(new MouseEvent('pointerleave'));
        if(b.classList.contains('nearby'))return false;
        click('.pdbRow [data-pocket="2"]');
        if(!$('.plate .caption').textContent.startsWith('1T46'))return false;
        click('.pocketToggle');if($('.pocketInfo'))return false;
        click('.pocketToggle');click('.pdbRow [data-pocket="0"]');
        return $('.plate .caption').textContent.startsWith('2HYY')&&fits();
        """#)
        try await verify(#"""
        click('[data-overview="0"]');
        const el=$('.residueContacts [data-jump]'),k=el.dataset.jump;
        el.click();if(current!==k||number!==el.dataset.siteNumber)return false;
        click('#goBack');if(current!=='sti'||!inspecting||!$('.pocketInfo')||$('.pocketScene').dataset.range!=='local')return false;
        click('[data-dim="2"]');if(!$('.structure svg'))return false;
        click('[data-rx-section=结构]');click('[data-pdb-page=STI]');
        if(!$('#pdbEntries').textContent.includes('2HYY'))return false;
        click('[data-route=structure]');change('#motif','phenol');
        if(!catalogue('drug').every(k=>records[k].groups.includes('phenol')))return false;
        aiddHandbook.reset();return true;
        """#)
        position(front,size:front.minSize,corner:topLeft(front))
        try await pause()
        try await verify(#"""
        tab('drug');click('#rxMode');click('#moreFilters');
        if(!fits()||list.clientHeight<105)return false;
        click('#hasPocket');
        if(!catalogue('drug').length||!catalogue('drug').every(k=>chemistry.pockets[k]?.models.length))return false;
        click('#clearFilters');finder.value='1IEP';search();
        click('.pocketToggle');
        if($('.plate .caption').textContent.indexOf('1IEP')!==0)return false;
        click('[data-rx-section=临床]');if(inspecting||!fits())return false;
        aiddHandbook.reset();return true;
        """#)
        position(front,size:frontSize,corner:topLeft(front))
        try await pause()
        try await verify(#"""
        tab('disease');return true;
        """#)
        dockCard()
        try await pause()
        try await capture("diseaseCard")
        let lead=try await js("$('#sheet .dirCard b').textContent")
        guard lead=="感染性疾病" else {print(lead);exit(54)}
        try await deskClick("'#sheet .dirCard'")
        guard expanded,try await js("dirNode().title")=="感染性疾病" else {print("Desktop drill failed");exit(54)}
        try await verify(#"""
        click('#sheet .dirCard');click('[data-lens=spectrum]');
        if(!directory.spectrum||!all('.sample').length)return false;
        click('[data-lens=spectrum][aria-pressed=true]');
        if(directory.spectrum||!$('#sheet .dirCard'))return false;
        finder.value='尿路感染';search();click('#sheet .dirCard');if(dirNode().topic?.id!=='uti')return false;
        click('#goBack');if(!directory.query)return false;
        click('#goBack');if(directory.query||dirNode().title!=='细菌感染')return false;
        aiddHandbook.reset();return true;
        """#)
        print("COMPLEX_VIEWS_OK")
        print("ATLAS_STUDY_OK")
    }
    func checkCatalogInput() async throws {
        // App-local scroll events only. The first-click overlay and the expanded view must both scroll.
        func wheel() async throws {
            let w:NSWindow = expanded ? front : desk
            // Wait for the resized view and its new scrolling layers to be committed.
            for _ in 0..<10 {
                let ready=try await js("innerWidth===\(Int(web.bounds.width))&&innerHeight===\(Int(web.bounds.height))&&list.querySelector('.figure svg')?'yes':'wait'")
                if ready=="yes" {break}
                try await pause()
            }
            _=try await web.takeSnapshot(configuration:nil)
            try await pause()
            let point=web.convert(NSPoint(x:120,y:180),to:nil)
            guard let cg=CGEvent(scrollWheelEvent2Source:nil,units:.pixel,wheelCount:1,wheel1:-191,wheel2:0,wheel3:0) else {exit(44)}
            // NSEvent(cgEvent:) has no window. Supply the view's window coordinates directly.
            cg.location=CGPoint(x:point.x,y:NSScreen.screens[0].frame.maxY-point.y)
            guard let event=NSEvent(cgEvent:cg) else {exit(44)}
            if expanded {web.scrollWheel(with:event)} else {surface.scrollWheel(with:event)}
            try await pause()
            for _ in 0..<6 {
                if try await js("list.scrollTop>0?'moved':'wait'")=="moved" {break}
                try await pause()
            }
            let report=try await js(#"""
            (()=>{
              const rect=list.getBoundingClientRect();
              const tile=document.elementFromPoint(rect.left+60,rect.top+60)?.closest('.entry');
              if(list.scrollTop<50||!tile?.querySelector('svg')||result.scrollTop!==0)
                return 'FAIL '+[list.scrollTop,tile?.dataset.key,!!tile?.querySelector('svg'),result.scrollTop].join(',');
              return tile.dataset.key;
            })()
            """#)
            guard !report.isEmpty,!report.hasPrefix("FAIL"),w === (expanded ? front : desk) else {
                print("Wheel failed",report,event.locationInWindow,point)
                exit(45)
            }
            if !expanded {
                try await deskClick("'[data-key=\""+report+"\"]'")
                guard expanded,try await js("current")==report else {exit(46)}
            }
        }
        for kind in ["group","drug"] {
            _=try await js("aiddHandbook.reset();action({tab:'\(kind)'});if(directory)quickDrugs();'ok'")
            try await pause()
            try await wheel()
            try await capture(kind+"Scrolled")
            _=try await js("list.scrollTop=0;'ok'")
            dockCard()
            try await pause()
            try await wheel()
        }
        print("CATALOG_WHEEL_OK")
        _=try await js("aiddHandbook.reset();'ok'")
    }
    func checkCategoryLocks() async throws {
        func expect(_ body:String) async throws {
            let report=try await js(#"""
            (()=>{
              const tab=k=>{$('[data-tab='+k+']').click();if(directory)quickDrugs()},lock=$('#categoryLock'),picker=$('#category');
              const pick=v=>{picker.value=v;picker.dispatchEvent(new Event('change'))};
              const matches=(category,locked)=>picker.value===category&&lock.getAttribute('aria-pressed')===String(locked)
                && list.children.length===catalogue(records[current].kind).length
                && (!category||all('#catalog .entry').every(t=>categoryOf(records[t.dataset.key])===category));
            """#+body+"})()?'ok':'unexpected state'")
            guard report=="ok" else {print("FAIL category lock",body);exit(47)}
        }
        try await expect(#"""
        aiddHandbook.reset();
        for(const kind of ['group','drug']){
          tab(kind);if(!matches('',false))return false;
          const category=sections[kind][1];
          pick(category);all('#catalog .entry').at(-1).click();
          if(!matches(category,false))return false;
          tab('aa');tab(kind);if(!matches('',false))return false;
          pick(category);tab(kind);if(!matches('',false))return false;
          pick(category);aiddHandbook.restore(aiddHandbook.state());aiddHandbook.display(true);
          if(!matches('',false))return false;
        }
        pick('激酶与信号');tab('aa');finder.value='STI-571';search();
        if(current!=='sti'||!matches('',false))return false;
        tab('group');pick('环系');lock.click();
        return matches('环系',true);
        """#)
        try await capture("groupLocked")
        try await expect(#"""
        tab('drug');if(!matches('',false))return false;
        pick('抗菌');lock.click();pick('激酶与信号');
        tab('aa');tab('group');if(!matches('环系',true))return false;
        const state=JSON.parse(JSON.stringify(aiddHandbook.state()));
        aiddHandbook.reset();aiddHandbook.restore(state);aiddHandbook.display(true);
        if(!matches('环系',true))return false;
        openEntry('rx2244','ester');
        if(current!=='rx2244'||browsing.drug.motif!=='ester')return false;
        $('#goBack').click();if(!matches('环系',true))return false;
        tab('drug');return matches('激酶与信号',true)&&!$('#motif').value;
        """#)
        try await capture("drugLocked")
        dockCard()
        try await pause()
        guard try await js("$('#category').value")=="激酶与信号" else {exit(48)}
        present()
        try await pause()
        try await expect(#"""
        if(!matches('激酶与信号',true))return false;
        lock.click();return matches('激酶与信号',false);
        """#)
        dockCard()
        try await pause()
        present()
        try await pause()
        try await expect(#"""
        if(!matches('',false))return false;
        tab('group');if(!matches('环系',true))return false;
        $('#clearFilters').click();tab('drug');tab('group');
        if(!matches('',false))return false;
        aiddHandbook.restore({current:'imi',categoryLocks:{group:'invalid',drug:'unknown'}});
        aiddHandbook.display(true);
        if(!matches('',false))return false;
        aiddHandbook.reset();return true;
        """#)
        print("CATEGORY_LOCKS_OK")
    }
    func checkCatalogScroll() async throws {
        let report=try await js(#"""
        (()=>{
          aiddHandbook.reset();
          const tab=kind=>{$('[data-tab='+kind+']').click();if(directory)quickDrugs()};
          const visible=tile=>{
            const box=list.getBoundingClientRect(),rect=tile.getBoundingClientRect();
            return rect.height>0&&rect.top>=box.top-1&&rect.bottom<=box.bottom+1;
          };
          const offsets={};
          for(const kind of ['group','drug']){
            tab(kind);
            const keys=groups[kind],before=current,detail=result.firstElementChild;
            if(all('#catalog .entry').length!==keys.length||!['auto','scroll'].includes(getComputedStyle(list).overflowY)
              ||list.scrollHeight<=list.clientHeight||list.scrollWidth>list.clientWidth+1)return kind+' layout';
            result.scrollTop=30;
            const right=result.scrollTop,tools=$('#browseTools').getBoundingClientRect().top;
            list.scrollTop=list.scrollHeight;
            const bottom=list.scrollTop,tile=all('#catalog .entry').at(-1);
            if(!bottom||!visible(tile)||tile.dataset.key!==keys.at(-1)||current!==before
              ||result.firstElementChild!==detail||result.scrollTop!==right
              ||$('#browseTools').getBoundingClientRect().top!==tools)return kind+' independent scroll';
            tile.click();
            if(current!==keys.at(-1)||Math.abs(list.scrollTop-bottom)>1
              ||$('#catalog .entry[aria-pressed=true]')?.dataset.key!==current
              ||$('.book-title h2').textContent!==records[current].cn)return kind+' last card';

            // Leave the selected card off-screen and make sure we recover the reading position.
            list.scrollTop=bottom/2;
            offsets[kind]=list.scrollTop;
            result.scrollTop=35;
            const detailTop=result.scrollTop,key=current;
            $(kind==='group'?'.neighbors [data-examples]':'.drug-links [data-jump]').click();
            if(records[current].kind===kind)return kind+' related entry';
            $('#goBack').click();
            if(current!==key||Math.abs(list.scrollTop-offsets[kind])>1||Math.abs(result.scrollTop-detailTop)>1)
              return kind+' history';
          }
          tab('aa');
          for(const kind of ['group','drug']){
            tab(kind);
            if(Math.abs(list.scrollTop-offsets[kind])>1)return kind+' tab position';
          }
          for(const key of [groups.drug[0],groups.drug.at(-1)]){
            finder.value='CID '+records[key].cid;search();
            if(current!==key||!visible($('#catalog .entry[aria-pressed=true]')))return key+' search';
          }
          aiddHandbook.reset();
          return 'ok';
        })()
        """#)
        guard report=="ok" else {print("FAIL catalogue scroll",report);exit(43)}
        print("CATALOG_SCROLL_OK")
    }
    func capture(_ name:String) async throws {
        try await pause()
        if ["balls","large3D","atlas3d","wide3d","extra3d"].contains(name) {
            let pixels = #"""
            (()=>all('canvas').length&&all('canvas').every(c=>Math.abs(c.width/c.height-c.clientWidth/c.clientHeight)<0.03
                &&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(v=>v!==0))?'painted':
                JSON.stringify([document.visibilityState,all('canvas').map(c=>[c.width,c.height,c.clientWidth,c.clientHeight])]))()
            """#
            var status=try await js(pixels)
            for _ in 0..<5 where status != "painted" {
                try await pause()
                status=try await js(pixels)
            }
            print("3D",name,front.occlusionState.rawValue,status)
            if status != "painted" {exit(19)}
        }
        let image=try await web.takeSnapshot(configuration:nil)
        let url=Bundle.main.bundleURL.deletingLastPathComponent().appendingPathComponent(name+".png")
        let png=NSBitmapImageRep(data:image.tiffRepresentation!)!.representation(using:.png,properties:[:])!
        try png.write(to:url)
        print(name,try await js(#"JSON.stringify([innerWidth,innerHeight, aiddHandbook.state(),document.querySelector('article').scrollHeight-document.querySelector('article').clientHeight,document.querySelectorAll('.entry').length,document.querySelectorAll('canvas').length])"#))
    }
    // Send app-local secondary mouse events through the actual WKWebView.
    // Measure the painted model, including the ribbon mesh, in CSS pixels.
    func checkPan() async throws {
        _=try await js(#"""
        aiddHandbook.reset();choose('sti');openPocket(0);
        window.panEvents=[];
        for(const k of ['pointerdown','pointermove','pointerup','contextmenu','pointercancel','mousedown','mousemove','mouseup'])
          document.addEventListener(k,e=>panEvents.push([k,e.button,e.buttons,e.defaultPrevented,e.target.tagName]));
        window.paintCenter=()=>{
          const c=$('.pocketScene canvas'),w=c.width,h=c.height;
          const data=c.getContext('2d').getImageData(0,0,w,h).data;
          let x=0,y=0,n=0;
          // Use the teal protein chain / ligand atoms. Labels at the
          // edge stop at the margin and should not bias the centroid.
          for(let i=0;i<w*h;i++){
            const j=4*i;
            if(data[j+3]>96&&data[j+1]>120&&data[j+1]>data[j+2]&&data[j+1]>data[j]*1.4){
              x+=i%w;y+=Math.floor(i/w);n++;
            }
          }
          return [x*c.clientWidth/(n*w),y*c.clientHeight/(n*h)];
        };'ok'
        """#)
        try await pause()
        for full in [true,false] {
            if !full { _=try await js("document.querySelector('[data-overview=\"0\"]').click();'ok'") }
            try await pause()
            let pt=try await js(#"""
            (()=>{const c=$('.pocketScene canvas').getBoundingClientRect();
            window.beforePan=paintCenter();panEvents.length=0;
            return [c.x+c.width/2,c.y+c.height/2].join(',')})()
            """#)
            let xy=pt.split(separator:",").compactMap{Double($0)}
            guard xy.count==2 else {exit(61)}
            for (i,type) in [NSEvent.EventType.rightMouseDown,.rightMouseDragged,.rightMouseDragged,.rightMouseUp].enumerated() {
                let f=Double(min(i,2)),y=xy[1]+f*9
                let point=web.convert(NSPoint(x:xy[0]+f*5,y:web.isFlipped ? y:web.bounds.height-y),to:nil)
                guard let event=NSEvent.mouseEvent(with:type,location:point,modifierFlags:[],timestamp:ProcessInfo.processInfo.systemUptime,
                      windowNumber:front.windowNumber,context:nil,eventNumber:i,clickCount:1,pressure:1) else {exit(61)}
                front.sendEvent(event)
                try await Task.sleep(nanoseconds:70_000_000)
            }
            try await pause()
            let report=try await js(#"""
            (()=>{const [x,y]=paintCenter().map((v,i)=>v-beforePan[i]);
            const menu=panEvents.find(e=>e[0]==='contextmenu');
            return Math.abs(x-10)<1&&Math.abs(y-18)<1&&(!menu||menu[3])?'ok '+x.toFixed(2)+','+y.toFixed(2):JSON.stringify([x,y,panEvents])})()
            """#)
            print("Right drag",full,report)
            guard report.hasPrefix("ok ") else {exit(61)}
            try await capture(full ? "panProtein":"panPocket")
        }
        print("PAN_OK")
    }
    func check() async {
        do {
            try await pause()
            if CommandLine.arguments.contains("--check-pan") {
                present()
                try await pause()
                try await checkPan()
                NSApp.terminate(nil)
                return
            }
            if CommandLine.arguments.contains("--check-branches") {
                present()
                try await pause()
                try await checkBranches()
                NSApp.terminate(nil)
                return
            }
            if CommandLine.arguments.contains("--check-atlas") {
                present()
                try await pause()
                try await checkAtlasStudy()
                NSApp.terminate(nil)
                return
            }
            if CommandLine.arguments.contains("--check-catalog") {
                present()
                try await pause()
                try await checkCatalogInput()
                try await checkCatalogScroll()
                try await checkCategoryLocks()
                NSApp.terminate(nil)
                return
            }
            let initial=desk.frame
            print("Desktop",initial,desk.level.rawValue,desk.collectionBehavior.rawValue)
            guard desk.isVisible && desk.level.rawValue<0 && desk.collectionBehavior.contains(.stationary) else {exit(3)}
            try await capture("card")
            try await checkThemes()
            try await checkFonts(17)
            try await deskClick(#"'[data-size="2"]'"#)
            guard !expanded && desk.frame.size==compactSize else {exit(12)}
            try await checkFonts(19)
            try await capture("large")
            try await deskClick(#"'[data-size="-2"]'"#)
            try await deskClick(#"'[data-size="-2"]'"#)
            try await checkFonts(15)
            try await deskClick(#"'[data-size="2"]'"#)
            try await deskClick(#"'[data-key="D"]'"#)
            NSApp.activate()
            let selected=try await js("aiddHandbook.state().current")
            print("Focused",selected,"level",front.level.rawValue,"window",front.frame)
            guard expanded && front.isVisible && front.level == .normal && !front.hidesOnDeactivate && selected=="D" else {exit(4)}
            try await checkFonts(17)
            try await capture("expanded")
            position(front,size:front.minSize,corner:topLeft(front))
            _=try await js(#"document.querySelector('[data-size="2"]').click();'ok'"#)
            try await checkFonts(19)
            try await capture("minWindow")
            try await checkComparison()
            position(front,size:frontSize,corner:topLeft(front))
            _=try await js(#"document.querySelector('[data-layout="draw"]').click();choose('H');'ok'"#)
            try await capture("aligned")
            _=try await js(#"document.querySelector('[data-dim="3"]').click();'ok'"#)
            try await capture("balls")
            let test=try await js(#"(()=>{const tests=['His94','4G0C','STI-571','咪唑','Arg120','Orn94','D-Ala42','4-FPhe51','β-Ala'];return tests.map(t=>{finder.value=t;search();return aiddHandbook.state().current+number}).join(',')})()"#)
            print("Search",test)
            guard test=="H94,azm,sti,imi,R120,orn94,dal42,f4f51,bal" else {exit(5)}
            _=try await js("choose('azm');'ok'")
            try await capture("drug")
            try await checkThemeContinuity()
            try await checkPHLock()
            try await checkCatalogScroll()
            try await checkCategoryLocks()
            try await checkCatalogInput()
            try await checkHandbook()
            try await checkAtlasStudy()
            try await checkOrder()
            _=try await js("choose('H');'ok'")
            front.performClose(nil)
            try await capture("grid-card")
            guard !expanded && desk.isVisible && !front.isVisible else {exit(6)}
            present()
            try await pause()
            guard front.level == .normal && front.isVisible && !(front is NSPanel) else {exit(13)}
            _=try await js("aiddHandbook.reset();'ok'")
            try await pause()
            dockCard()
            try await pause()
            guard !expanded && desk.isVisible && desk.frame==initial else { print(desk.frame,initial);exit(7) }
            print("WINDOW_TEST_OK")
            NSApp.terminate(nil)
        }catch{print(error);exit(8)}
    }
}
#endif
