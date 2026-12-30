# MeLab — Windows-системные операции: дефолтный аудиовыход, дерево процессов игр, запуск файлов, поиск MPC-HC.
import os, ctypes
from ctypes import wintypes
import wasapi

# Windows API для отслеживания процессов
kernel32 = ctypes.windll.kernel32
TH32CS_SNAPPROCESS = 0x2

class PROCESSENTRY32W(ctypes.Structure):
    _fields_ = [
        ("dwSize", wintypes.DWORD),
        ("cntUsage", wintypes.DWORD),
        ("th32ProcessID", wintypes.DWORD),
        ("th32DefaultHeapID", ctypes.POINTER(ctypes.c_ulong)),
        ("th32ModuleID", wintypes.DWORD),
        ("cntThreads", wintypes.DWORD),
        ("th32ParentProcessID", wintypes.DWORD),
        ("pcPriClassBase", ctypes.c_long),
        ("dwFlags", wintypes.DWORD),
        ("szExeFile", ctypes.c_wchar * 260)
    ]

def get_all_processes():
    """Возвращает list of (pid, ppid, name)"""
    kernel32.CreateToolhelp32Snapshot.restype=wintypes.HANDLE
    kernel32.CreateToolhelp32Snapshot.argtypes=[wintypes.DWORD,wintypes.DWORD]
    kernel32.Process32FirstW.argtypes=[wintypes.HANDLE,ctypes.POINTER(PROCESSENTRY32W)]
    kernel32.Process32NextW.argtypes=[wintypes.HANDLE,ctypes.POINTER(PROCESSENTRY32W)]
    kernel32.CloseHandle.argtypes=[wintypes.HANDLE]
    snapshot=kernel32.CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS,0)
    if not snapshot or snapshot==wintypes.HANDLE(-1).value:
        return []
    pe=PROCESSENTRY32W()
    pe.dwSize=ctypes.sizeof(PROCESSENTRY32W)
    result=[]
    if kernel32.Process32FirstW(snapshot,ctypes.byref(pe)):
        while True:
            result.append((pe.th32ProcessID,pe.th32ParentProcessID,pe.szExeFile))
            if not kernel32.Process32NextW(snapshot,ctypes.byref(pe)):
                break
    kernel32.CloseHandle(snapshot)
    return result

MPC_PATHS=[
    r'C:\Program Files (x86)\K-Lite Codec Pack\MPC-HC64\mpc-hc64.exe',
    r'C:\Program Files\K-Lite Codec Pack\MPC-HC64\mpc-hc64.exe',
    r'C:\Program Files (x86)\K-Lite Codec Pack\MPC-HC\mpc-hc.exe',
    r'C:\Program Files\MPC-HC\mpc-hc64.exe',
    r'C:\Program Files (x86)\MPC-HC\mpc-hc.exe',
]
def find_player():
    for p in MPC_PATHS:
        if os.path.isfile(p): return p
    return ''

def shell_open(p, cwd=None):
    r=ctypes.windll.shell32.ShellExecuteW(None,'open',p,None,cwd,1)
    if r<=32: raise OSError('ShellExecute code %s'%r)

# --- переключение устройства воспроизведения по умолчанию в Windows (IPolicyConfig) ---
import ctypes as _ct
class _GUID(_ct.Structure):
    _fields_=[('Data1',_ct.c_ulong),('Data2',_ct.c_ushort),('Data3',_ct.c_ushort),('Data4',_ct.c_ubyte*8)]
def _guid(s):
    b=bytes.fromhex(s.replace('-','')); g=_GUID()
    g.Data1=int.from_bytes(b[0:4],'big'); g.Data2=int.from_bytes(b[4:6],'big'); g.Data3=int.from_bytes(b[6:8],'big')
    g.Data4=(_ct.c_ubyte*8)(*b[8:16]); return g
class _PROPVARIANT(_ct.Structure):
    _fields_=[('vt',_ct.c_ushort),('r1',_ct.c_ushort),('r2',_ct.c_ushort),('r3',_ct.c_ushort),('p',_ct.c_void_p)]
class _PROPERTYKEY(_ct.Structure):
    _fields_=[('fmtid',_GUID),('pid',_ct.c_ulong)]
def _call(ptr, idx, restype, argtypes, *a):
    vt=_ct.cast(ptr,_ct.POINTER(_ct.c_void_p))[0]
    fp=_ct.cast(vt,_ct.POINTER(_ct.c_void_p))[idx]
    return _ct.WINFUNCTYPE(restype,_ct.c_void_p,*argtypes)(fp)(ptr,*a)
def set_default_audio(name):
    if os.name!='nt': return False,'only windows'
    want=wasapi._norm(name)
    if not want: return False,'empty name'
    ole=_ct.windll.ole32
    ole.CoInitializeEx(None,0x0)
    try:
        clsid=_guid('BCDE0395-E52F-467C-8E3D-C4579291692E'); iid=_guid('A95664D2-9614-4F35-A746-DE8DB63617E6')
        enum=_ct.c_void_p()
        if ole.CoCreateInstance(_ct.byref(clsid),None,0x17,_ct.byref(iid),_ct.byref(enum))!=0 or not enum:
            return False,'CoCreateInstance enumerator failed'
        col=_ct.c_void_p()
        if _call(enum,3,_ct.c_long,[_ct.c_int,_ct.c_ulong,_ct.POINTER(_ct.c_void_p)],0,0x1,_ct.byref(col))!=0 or not col:
            return False,'EnumAudioEndpoints failed'
        cnt=_ct.c_ulong(); _call(col,3,_ct.c_long,[_ct.POINTER(_ct.c_ulong)],_ct.byref(cnt))
        key=_PROPERTYKEY(); key.fmtid=_guid('A45C254E-DF1C-4EFD-8020-67D146A850E0'); key.pid=14
        best=None; best_name=''
        for i in range(cnt.value):
            dev=_ct.c_void_p()
            if _call(col,4,_ct.c_long,[_ct.c_ulong,_ct.POINTER(_ct.c_void_p)],i,_ct.byref(dev))!=0 or not dev: continue
            idp=_ct.c_void_p(); devid=''
            if _call(dev,5,_ct.c_long,[_ct.POINTER(_ct.c_void_p)],_ct.byref(idp))==0 and idp:
                devid=_ct.wstring_at(idp); ole.CoTaskMemFree(idp)
            st=_ct.c_void_p(); dname=''
            if _call(dev,4,_ct.c_long,[_ct.c_ulong,_ct.POINTER(_ct.c_void_p)],0,_ct.byref(st))==0 and st:
                pv=_PROPVARIANT()
                if _call(st,5,_ct.c_long,[_ct.POINTER(_PROPERTYKEY),_ct.POINTER(_PROPVARIANT)],_ct.byref(key),_ct.byref(pv))==0 and pv.vt==31 and pv.p:
                    dname=_ct.wstring_at(pv.p)
                ole.PropVariantClear(_ct.byref(pv)); _call(st,2,_ct.c_ulong,[])
            _call(dev,2,_ct.c_ulong,[])
            d=wasapi._norm(dname)
            if not d or not devid: continue
            if d==want: best=devid; best_name=dname; break
            if best is None and (want in d or d in want): best=devid; best_name=dname
        _call(col,2,_ct.c_ulong,[]); _call(enum,2,_ct.c_ulong,[])
        if not best: return False,'device not found: '+name
        pclsid=_guid('870AF99C-171D-4F9E-AF0D-E63DF40C2BC9'); piid=_guid('F8679F50-850A-41CF-9C72-430F290290C8')
        pc=_ct.c_void_p()
        if ole.CoCreateInstance(_ct.byref(pclsid),None,0x17,_ct.byref(piid),_ct.byref(pc))!=0 or not pc:
            return False,'IPolicyConfig unavailable'
        okall=True
        for role in (0,1,2):  # eConsole, eMultimedia, eCommunications
            if _call(pc,13,_ct.c_long,[_ct.c_wchar_p,_ct.c_int],best,role)!=0: okall=False
        _call(pc,2,_ct.c_ulong,[])
        return okall, ('default -> '+best_name) if okall else 'SetDefaultEndpoint failed'
    except Exception as e:
        return False, str(e)
    finally:
        try: ole.CoUninitialize()
        except Exception: pass

_game_root_pids={}
def game_tree_alive():
    global _game_root_pids
    if not _game_root_pids: return False
    procs=get_all_processes()
    live={pid:name.lower() for pid,ppid,name in procs}
    roots={pid for pid,nm in _game_root_pids.items() if live.get(pid)==nm}
    if not roots:
        _game_root_pids={}
        return False
    children={}
    for pid,ppid,name in procs:
        children.setdefault(ppid,[]).append(pid)
    stack=list(roots); seen=set(roots)
    while stack:
        pid=stack.pop()
        for ch in children.get(pid,[]):
            if ch in seen: continue
            seen.add(ch); _game_root_pids[ch]=live[ch]; stack.append(ch)
    _game_root_pids={pid:nm for pid,nm in _game_root_pids.items() if live.get(pid)==nm}
    return True