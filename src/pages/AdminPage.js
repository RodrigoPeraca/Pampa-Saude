// src/pages/AdminPage.js
import React, { useState, useRef } from "react";
import "./AdminPage.css";

// URL da API na VPS. Pode ser trocada pela variável REACT_APP_API_URL no Vercel.
const API_URL = (
  process.env.REACT_APP_API_URL || "https://pampa-saude-api.duckdns.org"
).replace(/\/$/, "");

const TOKEN_KEY = "ps_admin_token";
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Formata bytes para exibição amigável
const formatFileSize = (bytes) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const readStoredToken = () => {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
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

  // Estados de imagem
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [imageUrl, setImageUrl] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const fileInputRef = useRef(null);
  const xhrRef = useRef(null);

  const resetImage = () => {
    if (xhrRef.current) {
      xhrRef.current.abort();
      xhrRef.current = null;
    }
    setImageFile(null);
    setImagePreview(null);
    setImageUrl(null);
    setUploadProgress(0);
    setIsUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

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
    resetImage();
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

  // Upload para a VPS com XMLHttpRequest (o fetch não informa o progresso do envio)
  const uploadImage = (file) => {
    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;

    const formData = new FormData();
    formData.append("image", file);

    setIsUploading(true);
    setUploadProgress(0);

    xhr.open("POST", `${API_URL}/upload-image`);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        setUploadProgress(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      xhrRef.current = null;
      setIsUploading(false);

      let data = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        // resposta sem JSON
      }

      if (xhr.status === 401) {
        logout("Sessão expirada. Entre novamente.");
        return;
      }

      if (xhr.status >= 200 && xhr.status < 300 && data.url) {
        setImageUrl(data.url);
        setUploadProgress(100);
      } else {
        resetImage();
        setError(data.error || "Erro no upload. Tente novamente.");
      }
    };

    xhr.onerror = () => {
      xhrRef.current = null;
      resetImage();
      setError("Sem conexão com o servidor. Tente novamente.");
    };

    xhr.send(formData);
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError("Use uma imagem JPG, PNG ou WebP.");
      e.target.value = "";
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      setError("A imagem deve ter no máximo 5 MB.");
      e.target.value = "";
      return;
    }

    setError("");
    setImageUrl(null);
    setUploadProgress(0);
    setImageFile(file);

    const reader = new FileReader();
    reader.onloadend = () => setImagePreview(reader.result);
    reader.readAsDataURL(file);

    uploadImage(file);
  };

  const handleRemoveImage = () => {
    resetImage();
    setError("");
  };

  const handleSend = async () => {
    if (!title.trim() || !body.trim()) {
      setError("Preencha o título e a mensagem.");
      return;
    }

    if (isUploading) {
      setError("Aguarde o upload da imagem terminar.");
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
          ...(imageUrl && { image: imageUrl }),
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
      resetImage();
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

  const isSendDisabled = loading || isUploading || (imageFile && !imageUrl);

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

        <label className="admin-label">Imagem (opcional)</label>

        {!imageFile ? (
          <>
            <input
              ref={fileInputRef}
              className="admin-input-file-hidden"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleImageChange}
              id="image-upload"
            />
            <label htmlFor="image-upload" className="admin-file-label">
              📎 Selecionar imagem
            </label>
          </>
        ) : (
          <div className="admin-image-block">
            {imagePreview && (
              <img
                src={imagePreview}
                alt="Preview"
                className="admin-image-preview"
              />
            )}

            <div className="admin-image-info">
              <span className="admin-image-name">{imageFile.name}</span>
              <span className="admin-image-size">
                {formatFileSize(imageFile.size)}
              </span>
            </div>

            {isUploading && (
              <div className="admin-progress-wrapper">
                <div
                  className="admin-progress-bar"
                  style={{ width: `${uploadProgress}%` }}
                />
                <span className="admin-progress-label">
                  {uploadProgress < 100
                    ? `Upload ${uploadProgress}%`
                    : "Processando imagem..."}
                </span>
              </div>
            )}

            {imageUrl && !isUploading && (
              <p className="admin-upload-success">✅ Upload concluído</p>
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
          disabled={isSendDisabled}
        >
          {loading
            ? "Enviando..."
            : isUploading
            ? "Aguardando upload..."
            : "Enviar para Todos"}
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
