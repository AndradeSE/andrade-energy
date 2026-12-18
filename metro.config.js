const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const fs = require('fs');
const path = require('path');
const modules = fs.realpathSync(path.join(__dirname, 'node_modules'));
if (modules !== path.join(__dirname, 'node_modules')) {
  config.watchFolders = [...(config.watchFolders || []), modules, path.join(path.dirname(modules), 'vendor')];
  config.resolver.nodeModulesPaths = [modules, path.join(__dirname, 'node_modules')];
  config.resolver.extraNodeModules = { ...(config.resolver.extraNodeModules || {}), '@babel/runtime': path.join(modules, '@babel/runtime') };
}
config.maxWorkers = 2;

// O tema escuro vem do plugin Babel mobile-theme.cjs. O Metro não inclui o
// babel.config.js nem plugins locais na chave do cache, então uma pasta com
// cache antigo gerava pacotes sem o tema (só a barra mudava). A versão do cache
// passa a depender do conteúdo desses arquivos.
const themeCacheFiles = ['babel.config.js', 'mobile-theme.cjs'];
config.cacheVersion = [config.cacheVersion || '', require('crypto').createHash('sha256')
  .update(themeCacheFiles.map((file) => fs.readFileSync(path.join(__dirname, file), 'utf8')).join('\0'))
  .digest('hex').slice(0, 16)].join(':');

// Artefatos locais grandes não fazem parte do aplicativo. Além de acelerar o
// bundle, isto evita falhas EPERM ao Metro percorrer ferramentas de vídeo.
config.resolver.blockList = [
  /[/\\]tmp[/\\].*/,
  /[/\\]output[/\\].*/,
  /[/\\]\.codex-[^/\\]*[/\\].*/,
  /[/\\]dist-gerador[/\\].*/,
];

module.exports = config;
