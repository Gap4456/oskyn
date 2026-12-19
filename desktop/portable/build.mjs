import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {unzipSync} from 'fflate';
import * as R from 'resedit';
const file='electron-v45.8.2-win32-x64.zip';
const out='Oskyn-Windows-x64';
if(fs.existsSync(out))throw Error('Rename or move the existing '+out+' folder first.');
if(!fs.existsSync(file)){
  console.log('Downloading Electron 45.8.2 for Windows x64...');
  const res=await fetch('https://github.com/electron/electron/releases/download/v45.8.2/'+file);
  if(!res.ok)throw Error('Download failed: '+res.status);
  fs.writeFileSync(file,Buffer.from(await res.arrayBuffer()));
}
const zip=fs.readFileSync(file);
if(createHash('sha256').update(zip).digest('hex')!=='995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3')throw Error('Bad Electron checksum. Remove '+file+' and retry.');
console.log('Preparing Oskyn...');
const files=unzipSync(zip);
for(const [name,bytes] of Object.entries(files)){
  if(name.endsWith('/')||name==='resources/default_app.asar'||name==='electron.exe')continue;
  const target=path.join(out,name==='LICENSE'?'LICENSE.electron.txt':name);
  fs.mkdirSync(path.dirname(target),{recursive:true});
  fs.writeFileSync(target,bytes);
}
const exe=R.NtExecutable.from(files['electron.exe']),res=R.NtExecutableResource.from(exe);
const icons=R.Data.IconFile.from(fs.readFileSync('app/oskyn.ico')).icons.map(i=>i.data);
R.Resource.IconGroupEntry.replaceIconsForResource(res.entries,1,1033,icons);
const vi=R.Resource.VersionInfo.fromEntries(res.entries)[0];
vi.setStringValues({lang:1033,codepage:1200},{FileDescription:'Oskyn',ProductName:'Oskyn',OriginalFilename:'Oskyn.exe',InternalName:'Oskyn',CompanyName:'Oskyn'});
vi.outputToResourceEntries(res.entries);
res.outputResource(exe);
fs.writeFileSync(path.join(out,'Oskyn.exe'),new Uint8Array(exe.generate()));
fs.cpSync('app',path.join(out,'resources','app'),{recursive:true});
console.log('Ready: '+out+'/Oskyn.exe');
