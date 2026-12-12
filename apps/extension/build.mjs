import {copyFileSync} from 'node:fs'
for(const file of ['manifest.json','sidepanel.html','style.css'])copyFileSync(file,`dist/${file}`)
