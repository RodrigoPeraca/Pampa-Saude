// src/pages/AdminPage.js
import React, { useState } from "react";
import "./AdminPage.css";

// URL da API na VPS. Pode ser trocada pela variável REACT_APP_API_URL no Vercel.
const API_URL = (
  process.env.REACT_APP_API_URL || "https://pampa-saude-api.duckdns.org"
).replace(/\/$/, "");

const TOKEN_KEY = "ps_admin_token";

const readStoredToken = () => {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

const isHttpsUrl = (value) => {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};

const AdminPage = () => {
  // O token fica só na aba (sessionStorage) e expira em 8h no servidor
  const [token, setToken] = useState(readStoredToken);

  const [user, setUser] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [imageBroken, setImageBroken] = useState(false);

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const saveToken = (value) => {
    try {
      sessionStorage.setItem(TOKEN_KEY, value);
    } catch {
      // sem sessionStorage: o token vale só até recarregar a página
    }
    setToken(value);
  };

  const logout = (message = "") => {
    try {
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      // ignora
    }
    setToken(null);
    setPassword("");
    setResult(null);
    setError("");
    setLoginError(message);
  };

  const handleLogin = async () => {
    if (!user || !password) {
      setLoginError("Informe usuário e senha.");
      return;
    }

    setLoginLoading(true);
    setLoginError("");

    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: user, password }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.token) {
        setLoginError(data.error || "Não foi possível entrar.");
        return;
      }

      saveToken(data.token);
      setPassword("");
    } catch {
      setLoginError("Sem conexão com o servidor. Tente novamente.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleImageUrlChange = (e) => {
    setImageUrl(e.target.value);
    setImageBroken(false);
    setError("");
  };

  const handleRemoveImage = () => {
    setImageUrl("");
    setImageBroken(false);
  };

  const handleSend = async () => {
    if (!title.trim() || !body.trim()) {
      setError("Preencha o título e a mensagem.");
      return;
    }

    const image = imageUrl.trim();
    if (image && !isHttpsUrl(image)) {
      setError("A URL da imagem deve começar com https://");
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);

    try {
      const response = await fetch(`${API_URL}/send-notification`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          ...(image && { image }),
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (response.status === 401) {
        logout("Sessão expirada. Entre novamente.");
        return;
      }

      if (!response.ok) {
        setError(data.error || "Erro ao enviar notificação. Tente novamente.");
        return;
      }

      setResult(data);
      setTitle("");
      setBody("");
      handleRemoveImage();
    } catch {
      setError("Sem conexão com o servidor. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <div className="admin-container">
        <div className="admin-card">
          <h2 className="admin-title">🔒 Área Administrativa</h2>
          <p className="admin-subtitle">Pampa Saúde</p>

          <input
            className="admin-input"
            type="text"
            placeholder="Usuário"
            value={user}
            onChange={(e) => setUser(e.target.value)}
            autoComplete="username"
          />

          <div className="admin-password-wrapper">
            <input
              className="admin-input admin-input-password"
              type={showPassword ? "text" : "password"}
              placeholder="Senha"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleLogin()}
              autoComplete="current-password"
            />
            <button
              className="admin-toggle-password"
              onClick={() => setShowPassword(!showPassword)}
              type="button"
            >
              {showPassword ? "🙈" : "👁️"}
            </button>
          </div>

          {loginError && <p className="admin-error">{loginError}</p>}

          <button
            className="admin-button"
            onClick={handleLogin}
            disabled={loginLoading}
          >
            {loginLoading ? "Entrando..." : "Entrar"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-container">
      <div className="admin-card">
        <h2 className="admin-title">📢 Enviar Notificação</h2>
        <p className="admin-subtitle">
          A mensagem será enviada para todos os dispositivos
        </p>

        <label className="admin-label">Título</label>
        <input
          className="admin-input"
          type="text"
          placeholder="Ex: Novo comunicado"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={50}
        />
        <small className="admin-counter">{title.length}/50</small>

        <label className="admin-label">Mensagem</label>
        <textarea
          className="admin-textarea"
          placeholder="Ex: Temos uma novidade para você!"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={200}
        />
        <small className="admin-counter">{body.length}/200</small>

        <label className="admin-label">URL da imagem (opcional, https)</label>
        <input
          className="admin-input"
          type="url"
          placeholder="https://exemplo.com/imagem.jpg"
          value={imageUrl}
          onChange={handleImageUrlChange}
        />

        {imageUrl.trim() && isHttpsUrl(imageUrl.trim()) && (
          <div className="admin-image-block">
            {!imageBroken ? (
              <img
                src={imageUrl.trim()}
                alt="Preview"
                className="admin-image-preview"
                onError={() => setImageBroken(true)}
              />
            ) : (
              <p className="admin-error">
                Não foi possível carregar a imagem dessa URL.
              </p>
            )}
            <button
              className="admin-remove-image"
              onClick={handleRemoveImage}
              type="button"
            >
              ✕ Remover imagem
            </button>
          </div>
        )}

        {error && <p className="admin-error">{error}</p>}

        {result && (
          <div className="admin-result">
            <p>✅ Notificação enviada com sucesso!</p>
            <p>
              📱 Total de dispositivos: <strong>{result.total}</strong>
            </p>
            <p>
              ✔️ Enviadas: <strong>{result.sent}</strong>
            </p>
            {result.failed > 0 && (
              <p>
                ⚠️ Falhas: <strong>{result.failed}</strong>
              </p>
            )}
            {result.removed > 0 && (
              <p>
                🗑️ Dispositivos removidos (token inválido):{" "}
                <strong>{result.removed}</strong>
              </p>
            )}
          </div>
        )}

        <button
          className="admin-button"
          onClick={handleSend}
          disabled={loading}
        >
          {loading ? "Enviando..." : "Enviar para Todos"}
        </button>

        <button
          className="admin-button-logout"
          onClick={() => logout()}
          type="button"
        >
          Sair
        </button>
      </div>
    </div>
  );
};

export default AdminPage;
