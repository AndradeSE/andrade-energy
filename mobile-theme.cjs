// Bind native presentation props to the theme without changing the component tree,
// forwarding refs through wrappers or modifying React Native / third-party modules.
const path = require("node:path");
module.exports = function mobileTheme({ types: t }) {
  const native = new Set(["View","Text","TextInput","SafeAreaView","ScrollView","FlatList","SectionList",
    "TouchableOpacity","TouchableHighlight","Pressable","KeyboardAvoidingView","ActivityIndicator",
    "Ionicons","MaterialIcons","MaterialCommunityIcons","Feather","FontAwesome","ImageBackground","ShortcutButton","LinearGradient","StatusBar"]);
  const attrs = {style:"style", contentContainerStyle:"style", columnWrapperStyle:"style",
    color:"ink", placeholderTextColor:"placeholder", selectionColor:"ink"};
  return {
    name: "andrade-mobile-theme",
    visitor: { Program(program, state) {
      const file = state.filename;
      if (!file) return;
      const rel = path.relative(__dirname, file).split(path.sep).join("/");
      if (!/^(app|components)\/.*\.tsx$/.test(rel) || /^components\/brand\//.test(rel)) return;
      const hook = program.scope.generateUidIdentifier("useMobileTheme");
      const bindings = new Map();
      program.traverse({
        JSXOpeningElement(node) {
          const tag = node.node.name;
          const name = t.isJSXIdentifier(tag) ? tag.name : tag.object?.name === "Animated" ? tag.property.name : "";
          if (!native.has(name)) return;
          // Only named component functions, never an event callback or map iteration.
          const component = node.findParent(p => {
            if (!p.isFunctionDeclaration() && !p.isArrowFunctionExpression() && !p.isFunctionExpression()) return false;
            const id = p.node.id || (p.parentPath.isVariableDeclarator() && p.parentPath.node.id);
            return id && t.isIdentifier(id) && /^[A-Z]/.test(id.name);
          });
          if (!component || component.node.async) return;
          const args = node.node.attributes;
          const text = name === "Text" || name === "TextInput";
          if (text && !args.some(a => t.isJSXSpreadAttribute(a) || a.name?.name === "style")) {
            args.push(t.jsxAttribute(t.jsxIdentifier("style"), t.jsxExpressionContainer(t.nullLiteral())));
          }
          for (const attr of args) {
            if (!t.isJSXAttribute(attr) || !attr.value) continue;
            const key = attr.name.name;
            const method = name === "LinearGradient" && key === "colors" ? "gradient" : name === "StatusBar" && key === "barStyle" ? "bar" : name === "StatusBar" && key === "backgroundColor" ? "back" : text && key === "style" ? "text" : attrs[key];
            if (typeof method !== "string") continue;
            const old = t.isJSXExpressionContainer(attr.value) ? attr.value.expression : attr.value;
            if (!t.isExpression(old)) continue;
            if (!bindings.has(component)) bindings.set(component,component.scope.generateUidIdentifier("appearance"));
            const call = t.callExpression(t.memberExpression(t.cloneNode(bindings.get(component)), t.identifier(method)), [old]);
            attr.value = t.jsxExpressionContainer(call);
          }
        },
      });
      if (!bindings.size) return;
      for (const [component, id] of bindings) {
        component.ensureBlock();
        component.get("body").unshiftContainer("body",t.variableDeclaration("const",[
          t.variableDeclarator(id,t.callExpression(t.cloneNode(hook),[])),
        ]));
      }
      const target = path.relative(path.dirname(file),path.join(__dirname,"theme/MobileTheme")).split(path.sep).join("/");
      program.unshiftContainer("body",t.importDeclaration([t.importSpecifier(hook,t.identifier("useMobileTheme"))], t.stringLiteral(target)));
    }},
  };
};
