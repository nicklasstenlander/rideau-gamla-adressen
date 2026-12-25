/*! Rideau har flyttat till rideau.nu. Den här filen finns kvar för sidor med
 * den gamla inbäddningskoden och laddar widgeten från den nya adressen. */
;(function () {
  var src = 'https://rideau.nu/embed.js'
  // Flera inbäddningar på samma sida: ladda widgeten en gång. Den hittar
  // själv alla .rideau-widget på sidan, även de som läggs till senare.
  if (document.querySelector('script[src="' + src + '"]')) return
  var script = document.createElement('script')
  script.async = true
  script.src = src
  ;(document.head || document.documentElement).appendChild(script)
})()
