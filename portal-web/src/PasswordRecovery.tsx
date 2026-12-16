import { useEffect, useState, type FormEvent } from "react";
import "./convite.css";

export default function PasswordRecovery({ apiUrl, mode }: {
  apiUrl: string;
  mode: "request" | "reset";
}) {
  const resetting = mode === "reset";
  const params = new URLSearchParams(window.location.search);
  const tipo = params.get("tipo") === "GERADOR" ? "GERADOR" : "CONSUMIDOR";
  const [token] = useState(() => resetting ? params.get("token")?.trim() ?? "" : "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (token) window.history.replaceState(window.history.state, "", window.location.pathname);
  }, [token]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const novaSenha = String(fields.get("novaSenha") ?? "");
    if (resetting && novaSenha !== fields.get("confirmacao")) {
      setError("As senhas não coincidem.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const endpoint = resetting ? "redefinir-senha" : "solicitar-recuperacao-senha";
      const body = resetting
        ? { token, novaSenha }
        : { email: String(fields.get("email") ?? "").trim(), tipo, origem: "WEB" };
      const response = await fetch(`${apiUrl}/auth/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        referrerPolicy: "origin",
        body: JSON.stringify(body),
      });
      if (response.ok) {
        setDone(true);
      } else if (response.status === 429) {
        setError("Muitas tentativas. Aguarde alguns minutos e tente novamente.");
      } else if (resetting && response.status === 400) {
        const data = await response.json();
        const invalidLink = data.message === "Este link é inválido, já foi usado ou expirou."
          || data.message === "Link de recuperação inválido.";
        setError(invalidLink ? data.message : "Não foi possível redefinir a senha. Tente novamente.");
      } else {
        setError("Não foi possível concluir a solicitação. Tente novamente.");
      }
    } catch {
      setError("Não foi possível concluir a solicitação. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="invite-page">
      <section className="invite-card" aria-labelledby="recovery-title">
        <a href="/">← Voltar ao login</a>
        <p className="invite-eyebrow">ANDRADE ENERGY</p>
        <h1 id="recovery-title">{resetting ? "Redefinir senha" : "Recuperar senha"}</h1>
        {done ? (
          <div className="invite-success" role="status">
            {resetting
              ? "Senha redefinida. Você já pode entrar com a nova senha."
              : "Se existir uma conta com esse e-mail, você receberá um link para redefinir a senha. Confira também a caixa de spam."}
          </div>
        ) : resetting && !token ? (
          <p className="invite-error" role="alert">Abra o link de recuperação recebido por e-mail.</p>
        ) : (
          <>
            <p className="invite-lead">
              {resetting
                ? "Crie uma nova senha com pelo menos 6 caracteres."
                : `Informe o e-mail da sua conta de ${tipo === "GERADOR" ? "gerador" : "consumidor"}.`}
            </p>
            <form className="invite-form" onSubmit={submit}>
              {resetting ? (
                <>
                  <label>Nova senha<input name="novaSenha" type="password" autoComplete="new-password" minLength={6} required /></label>
                  <label>Confirme a nova senha<input name="confirmacao" type="password" autoComplete="new-password" minLength={6} required /></label>
                </>
              ) : (
                <label>E-mail<input name="email" type="email" autoComplete="email" required /></label>
              )}
              {error && <p className="invite-error" role="alert">{error}</p>}
              <button disabled={busy}>
                {busy ? "Aguarde..." : resetting ? "Salvar nova senha" : "Enviar link de recuperação"}
              </button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}
