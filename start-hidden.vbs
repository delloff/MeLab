' MeLab — тихий запуск сервера при входе в Windows (без окна консоли).
' Ярлык на этот файл положи в автозагрузку: Win+R -> shell:startup -> Enter.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
bat = fso.GetParentFolderName(WScript.ScriptFullName) & "\start.bat"
sh.Run """" & bat & """ hidden", 0, False