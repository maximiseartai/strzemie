; Linki strzemie:// i pozycja „Otwórz za pomocą” przy plikach .json. Domyślnego programu do .json nie zmieniamy.
!macro customInstall
  WriteRegStr HKCU "Software\Classes\strzemie" "" "URL:Strzemię"
  WriteRegStr HKCU "Software\Classes\strzemie" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\strzemie\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  WriteRegStr HKCU "Software\Classes\Strzemie.Projekt" "" "Projekt Strzemienia"
  WriteRegStr HKCU "Software\Classes\Strzemie.Projekt\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr HKCU "Software\Classes\Strzemie.Projekt\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  WriteRegStr HKCU "Software\Classes\.json\OpenWithProgids" "Strzemie.Projekt" ""
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend

!macro customUnInstall
  ${ifNot} ${isUpdated}
    Delete "$APPDATA\Strzemie\agent.json"
    Delete "$APPDATA\Strzemie\agent-token.txt"
  ${endIf}
  DeleteRegKey HKCU "Software\Classes\strzemie"
  DeleteRegKey HKCU "Software\Classes\Strzemie.Projekt"
  DeleteRegValue HKCU "Software\Classes\.json\OpenWithProgids" "Strzemie.Projekt"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend
