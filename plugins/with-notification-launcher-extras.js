const fs = require("fs");
const path = require("path");
const { AndroidConfig, withFinalizedMod } = require("expo/config-plugins");

/**
 * O expo-web-browser (experimentalLauncherActivity) cria a
 * BrowserLauncherActivity como atividade de abertura do app. Ela abre a
 * MainActivity sem os dados do Intent. Quando o Android mostra um push com o
 * app em segundo plano, o toque chega a essa atividade com os dados do aviso,
 * que eram descartados: o app não sabia qual aviso foi tocado, não marcava a
 * leitura e não abria a tela certa.
 *
 * Este plugin roda no fim do prebuild, depois do expo-web-browser, e repassa os dados do push para
 * a MainActivity. A abertura comum pelo ícone continua igual, para não fechar
 * o navegador do login de e-mail.
 */
function withNotificationLauncherExtras(config) {
  // withFinalizedMod roda depois de todos os mods "dangerous", inclusive o do expo-web-browser.
  return withFinalizedMod(config, [
    "android",
    async (config) => {
      const dir = path.dirname(AndroidConfig.Paths.getProjectFilePath(config.modRequest.projectRoot, "MainApplication"));
      const file = path.join(dir, "BrowserLauncherActivity.kt");
      if (!fs.existsSync(file)) return config;
      const original = fs.readFileSync(file, "utf8");
      const pacote = /^package\s+([\w.]+)/m.exec(original)?.[1];
      if (!pacote) throw new Error("BrowserLauncherActivity sem package.");
      fs.writeFileSync(file, `package ${pacote}

import android.app.Activity
import android.content.Intent
import android.os.Bundle

class BrowserLauncherActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val application = application as MainApplication
    val extras = intent?.extras
    // Toque em aviso mostrado pelo Firebase: os dados precisam chegar ao app.
    if (extras != null && extras.containsKey("google.message_id")) {
      val abrir = Intent(this, MainActivity::class.java)
      abrir.putExtras(extras)
      abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      startActivity(abrir)
    } else if (!application.isActivityInBackStack(MainActivity::class.java)) {
      startActivity(Intent(this, MainActivity::class.java))
    }
    finish()
  }
}
`);
      return config;
    },
  ]);
}

module.exports = withNotificationLauncherExtras;
