const assert=require("node:assert/strict"),fs=require("fs"),vm=require("vm"),ts=require("typescript");
const compile=file=>ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
function renderer({release={version:"1.0.4",url:"https://apps.apple.com/app/id6811577530"},offline=false,storage=new Map()}={}) {
 let user=null,hooks=[],cursor=0,pending=[],appListener,eventListener,fetches=0;
 const constants={appOwnership:"standalone",nativeAppVersion:"1.0.3",expoConfig:{version:"9.9.9",ios:{bundleIdentifier:"com.unitedlinkgroup.mobile"}}};
 const same=(a,b)=>a&&a.length===b.length&&a.every((v,i)=>v===b[i]);
 const react={
  useState(initial){const i=cursor++;if(!hooks[i])hooks[i]={value:typeof initial==="function"?initial():initial};return [hooks[i].value,value=>{hooks[i].value=typeof value==="function"?value(hooks[i].value):value;}];},
  useRef(initial){const i=cursor++;if(!hooks[i])hooks[i]={current:initial};return hooks[i];},
  useCallback(fn,deps){const i=cursor++;if(!hooks[i]||!same(hooks[i].deps,deps))hooks[i]={fn,deps};return hooks[i].fn;},
  useEffect(fn,deps){const i=cursor++;if(!hooks[i]||!same(hooks[i].deps,deps)){const old=hooks[i];hooks[i]={deps};pending.push(()=>{old?.cleanup?.();hooks[i].cleanup=fn();});}}
 };
 const jsx=(tag,props)=>({tag,props});
 const versionExports={};
 vm.runInNewContext(compile("apps/mobile/src/services/appVersion.ts"),{exports:versionExports,require:()=>({__esModule:true,default:constants}),URL});
 const nativeVersionExports={};
 vm.runInNewContext(compile("apps/mobile/src/services/installedAppVersion.ts"),{exports:nativeVersionExports,require:name=>name==="expo-constants"?{__esModule:true,default:constants}:{get nativeApplicationVersion(){return constants.nativeAppVersion;}}});
 const modules={
  react:{__esModule:true,default:react,...react},
  "react/jsx-runtime":{jsx,jsxs:jsx},
  "react-native":{ActivityIndicator:"ActivityIndicator",Image:"Image",Modal:"Modal",Text:"Text",View:"View",TouchableOpacity:"Button",Platform:{OS:"ios"},Linking:{openURL:async()=>{}},AppState:{currentState:"active",addEventListener:(_,fn)=>{appListener=fn;return {remove(){}};}},DeviceEventEmitter:{addListener:(_,fn)=>{eventListener=fn;return {remove(){}};}}},
  "expo-constants":{__esModule:true,default:constants},
  "@react-native-async-storage/async-storage":{__esModule:true,default:{getItem:async key=>storage.get(key)||null,setItem:async(key,value)=>storage.set(key,value)}},
  "react-native-safe-area-context":{SafeAreaView:"SafeAreaView"},
  "../services/api":{__esModule:true,default:{get:async()=>{fetches++;if(offline)throw Error("offline");return {data:{release}};}}},
  "../services/appVersion":versionExports,
  "../services/installedAppVersion":nativeVersionExports,
  "../context/AuthContext":{useAuth:()=>({user})},
  "../../assets/logo.png":"logo",
 };
 const exported={};
 vm.runInNewContext(compile("apps/mobile/src/components/AppUpdateReminder.tsx"),{exports:exported,require:name=>{if(!(name in modules))throw Error(name);return modules[name];},URL,setInterval:()=>1,clearInterval(){}});
 const child={tag:"AppNavigator"};
 const render=()=>{cursor=0;const root=exported.default({children:child});assert.equal(root.props.children[0],child);return root.props.children[1];};
 const flush=async()=>{while(pending.length)pending.shift()();await new Promise(setImmediate);};
 return {render,flush,storage,constants,versions:{...versionExports,...nativeVersionExports},setUser(value){user=value;},setRelease(value){release=value;},setOffline(value){offline=value;},foreground(){appListener("active");},notice(){eventListener();},get fetches(){return fetches;}};
}
(async()=>{
 let r=renderer();assert.equal(r.render().props.visible,false);await r.flush();
 let gate=r.render();assert.equal(gate.props.visible,true);assert.equal(gate.props.presentationStyle,"fullScreen");gate.props.onRequestClose();assert.equal(r.render().props.visible,true);
 assert.equal(r.versions.installedVersion(),"1.0.3","native installed version must override manifest version");
 assert.equal(r.versions.isNewerVersion("1.0.10","1.0.9"),true);
 r.setOffline(true);r.foreground();await r.flush();assert.equal(r.render().props.visible,true,"offline check must not dismiss known mandatory update");
 const restart=renderer({offline:true,storage:r.storage});restart.render();await restart.flush();assert.equal(restart.render().props.visible,true,"required version survives restart");
 r.constants.nativeAppVersion="1.0.4";r.setOffline(false);r.foreground();await r.flush();assert.equal(r.render().props.visible,false);
 r=renderer({release:{version:"1.0.3",url:"https://apps.apple.com/app/id6811577530"}});r.render();await r.flush();assert.equal(r.render().props.visible,false);
 r.setUser({id:"officer"});assert.equal(r.render().props.visible,false,"login must not be covered by a routine refresh");await r.flush();assert.equal(r.render().props.visible,false);
 r.setRelease({version:"1.0.4",url:"https://apps.apple.com/app/id6811577530"});r.notice();await r.flush();assert.equal(r.render().props.visible,true);
 r.setOffline(true);r.foreground();await r.flush();assert.equal(r.render().props.visible,true,"a failed foreground check preserves a known required update");
 const offline=renderer({offline:true});offline.render();await offline.flush();assert.equal(offline.render().props.visible,false,"an unavailable check must not block sign-in");
 offline.setUser({id:"officer"});offline.render();await offline.flush();offline.foreground();await offline.flush();assert.equal(offline.render().props.visible,false,"reopening offline must not cover navigation");
 const preview=renderer();preview.constants.expoConfig.ios.bundleIdentifier="com.unitedlinkgroup.mobile.preview";assert.equal(preview.render().props.visible,false);await preview.flush();assert.equal(preview.fetches,0);
 console.log("Mandatory update checks passed: mandatory screen, background login/foreground checks, native version, notification recheck, persistent offline lock and preserved navigation.");
})().catch(error=>{console.error(error);process.exitCode=1;});
