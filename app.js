(() => {
  const $ = selector => document.querySelector(selector);

  const config = window.RUN_CONFIG || {};
  const db = config.SUPABASE_URL && config.SUPABASE_ANON_KEY
    ? supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY)
    : null;

  let user = null;
  let currentCampaign = null;
  let currentRole = null;
  let editingCharacterId = null;
  let selectedCharacter = null;
  let myCharacters = [];

  const fields = [
    "name", "age", "profession", "personality", "history", "features",
    "strength", "wisdom", "vigor", "agility",
    "pv_current", "det_current",
    "item1", "item2", "item3", "item4", "item5", "item6",
    "weapon_primary", "weapon_secondary", "ammo", "armor",
    "injuries", "conditions", "notes"
  ];

  const attributeNames = {
    strength: "Força",
    wisdom: "Sabedoria",
    vigor: "Vigor",
    agility: "Agilidade"
  };

  const usernameEmail = username =>
    username.trim().toLowerCase() + "@run.local";

  const escapeHtml = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));

  function authMessage(text) {
    $("#auth-message").textContent = text;
  }

  function showDashboard() {
    $("#auth-screen").classList.add("hidden");
    $("#dashboard").classList.remove("hidden");
    $("#logout").classList.remove("hidden");
    $("#username-display").textContent =
      user.user_metadata?.username || "Jogador";
  }

  function showTab(tab) {
    document.querySelectorAll(".dashboard-tab").forEach(button => {
      button.classList.toggle("active", button.dataset.tab === tab);
    });

    $("#sheets-section").classList.toggle("hidden", tab !== "sheets");
    $("#campaigns-section").classList.toggle("hidden", tab !== "campaigns");
    $("#campaign-view").classList.add("hidden");
  }

  document.querySelectorAll(".dashboard-tab").forEach(button => {
    button.onclick = () => showTab(button.dataset.tab);
  });

  // LOGIN E CADASTRO

  $("#login-tab").onclick = () => {
    $("#login-form").classList.remove("hidden");
    $("#register-form").classList.add("hidden");
    $("#login-tab").classList.add("active");
    $("#register-tab").classList.remove("active");
  };

  $("#register-tab").onclick = () => {
    $("#register-form").classList.remove("hidden");
    $("#login-form").classList.add("hidden");
    $("#register-tab").classList.add("active");
    $("#login-tab").classList.remove("active");
  };

  $("#register-form").onsubmit = async event => {
    event.preventDefault();

    if (!db) return authMessage("Configure o config.js primeiro.");

    const username = $("#register-username").value.trim();
    const password = $("#register-password").value;

    if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) {
      return authMessage("Username inválido.");
    }

    const { data, error } = await db.auth.signUp({
      email: usernameEmail(username),
      password,
      options: { data: { username } }
    });

    if (error) return authMessage(error.message);

    if (!data.session) {
      return authMessage(
        "Conta criada. Se a confirmação de email estiver ativa, desative-a no Supabase para este login por username funcionar."
      );
    }

    user = data.user;
    showDashboard();
    await loadCharacters();
    await loadCampaigns();
  };

  $("#login-form").onsubmit = async event => {
    event.preventDefault();

    if (!db) return authMessage("Configure o config.js primeiro.");

    const { data, error } = await db.auth.signInWithPassword({
      email: usernameEmail($("#login-username").value),
      password: $("#login-password").value
    });

    if (error) return authMessage("Username ou senha incorretos.");

    user = data.user;
    showDashboard();
    await loadCharacters();
    await loadCampaigns();
  };

  $("#logout").onclick = async () => {
    if (db) await db.auth.signOut();
    location.reload();
  };

  // FICHAS

  function resetCharacterForm() {
    $("#character-form").reset();
    editingCharacterId = null;

    $("#editor-title").textContent = "Nova ficha";
    $("#save-status").textContent = "Não salvo";

    const form = $("#character-form").elements;

    ["strength", "wisdom", "vigor", "agility"].forEach(key => {
      form[key].value = 1;
    });

    form.pv_current.value = 10;
    form.det_current.value = 10;

    updateAttributes();
  }

  $("#new-character").onclick = () => {
    if (myCharacters.length >= 3) {
      alert("Você já atingiu o limite de 3 fichas.");
      return;
    }

    resetCharacterForm();
    $("#character-editor").classList.remove("hidden");
    $("#character-editor").scrollIntoView({ behavior: "smooth" });
  };

  $("#cancel-character").onclick = () => {
    $("#character-editor").classList.add("hidden");
  };

  async function loadCharacters() {
    const { data, error } = await db
      .from("characters")
      .select("id,date,created_at,updated_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true });

    if (error) {
      $("#character-list").textContent = error.message;
      return;
    }

    myCharacters = (data || []).map(row => ({
      id: row.id,
      data: row.date || {}
    }));

    renderCharacters();
  }

  function renderCharacters() {
    const list = $("#character-list");
    list.innerHTML = "";

    if (!myCharacters.length) {
      list.innerHTML = '<div class="empty-state">Você ainda não criou nenhuma ficha.</div>';
      return;
    }

    myCharacters.forEach(character => {
      const card = document.createElement("article");
      card.className = "character-card";

      const title = document.createElement("h3");
      title.textContent = character.data.name || "Personagem sem nome";

      const info = document.createElement("p");
      info.textContent = [
        character.data.profession,
        character.data.age ? `${character.data.age} anos` : null
      ].filter(Boolean).join(" • ") || "Ficha ainda não preenchida.";

      const actions = document.createElement("div");
      actions.className = "card-actions";

      const edit = document.createElement("button");
      edit.className = "secondary";
      edit.textContent = "Editar";
      edit.onclick = () => editCharacter(character);

      const remove = document.createElement("button");
      remove.className = "secondary";
      remove.textContent = "Excluir";
      remove.onclick = () => deleteCharacter(character.id);

      actions.append(edit, remove);
      card.append(title, info, actions);
      list.append(card);
    });
  }

  function editCharacter(character) {
    editingCharacterId = character.id;
    fillCharacter(character.data);

    $("#editor-title").textContent = "Editar ficha";
    $("#save-status").textContent = "Alterações não salvas";
    $("#character-editor").classList.remove("hidden");
    $("#character-editor").scrollIntoView({ behavior: "smooth" });
  }

  async function deleteCharacter(id) {
    if (!confirm("Excluir esta ficha permanentemente? Se ela estiver vinculada a uma campanha, desvincule-a primeiro.")) return;

    const { error } = await db
      .from("characters")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      alert("Não foi possível excluir: " + error.message);
      return;
    }

    await loadCharacters();
  }

  function fillCharacter(data) {
    const form = $("#character-form");

    fields.forEach(field => {
      const input = form.elements[field];

      if (input && data[field] !== undefined) {
        input.value = data[field] ?? "";
      }
    });

    updateAttributes();
  }

  function readCharacter() {
    const form = $("#character-form");
    const data = {};

    fields.forEach(field => {
      const input = form.elements[field];

      data[field] = input.type === "number"
        ? (input.value === "" ? 0 : Number(input.value))
        : input.value.trim();
    });

    return data;
  }

  function updateAttributes() {
    const form = $("#character-form").elements;

    const values = ["strength", "wisdom", "vigor", "agility"]
      .map(key => Number(form[key].value));

    const used = values.reduce((sum, value) => sum + value, 0) - 4;

    $("#attribute-counter").textContent =
      `Pontos extras: ${used}/4`;

    $("#pv-maximum").textContent = `Máximo: ${values[2] * 10}`;
    $("#det-maximum").textContent = `Máximo: ${values[1] * 10}`;

    form.pv_current.max = values[2] * 10;
    form.det_current.max = values[1] * 10;

    return used === 4 && values.every(value =>
      Number.isInteger(value) && value >= 1 && value <= 3
    );
  }

  $("#character-form").oninput = event => {
    if (["strength", "wisdom", "vigor", "agility"].includes(event.target.name)) {
      updateAttributes();
    }
  };

  $("#character-form").onsubmit = async event => {
    event.preventDefault();

    const data = readCharacter();

    if (!updateAttributes()) {
      alert("Distribua exatamente 4 pontos extras. Cada atributo deve ficar entre 1 e 3.");
      return;
    }

    if (
      data.pv_current > data.vigor * 10 ||
      data.det_current > data.wisdom * 10 ||
      data.pv_current < 0 ||
      data.det_current < 0
    ) {
      alert("Confira os valores de PV e Determinação.");
      return;
    }

    $("#save-status").textContent = "Salvando...";

    let result;

    if (editingCharacterId) {
      result = await db
        .from("characters")
        .update({
          date: data,
          updated_at: new Date().toISOString()
        })
        .eq("id", editingCharacterId)
        .eq("user_id", user.id);
    } else {
      if (myCharacters.length >= 3) {
        alert("Você já atingiu o limite de 3 fichas.");
        return;
      }

      result = await db
        .from("characters")
        .insert({
          user_id: user.id,
          date: data
        });
    }

    if (result.error) {
      $("#save-status").textContent = "Erro ao salvar";
      alert(result.error.message);
      return;
    }

    $("#save-status").textContent = "Ficha salva!";
    $("#character-editor").classList.add("hidden");
    await loadCharacters();
  };

  // CAMPANHAS

  function generateInviteCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const values = crypto.getRandomValues(new Uint8Array(6));

    return Array.from(values, value =>
      chars[value % chars.length]
    ).join("");
  }

  async function loadCampaigns() {
    const { data, error } = await db
      .from("oneshot_members")
      .select("role,oneshots(id,name,description,invite_code,master_id)")
      .eq("user_id", user.id);

    const list = $("#campaign-list");
    list.innerHTML = "";

    if (error) {
      list.textContent = error.message;
      return;
    }

    const campaigns = (data || []).filter(member => member.oneshots);

    if (!campaigns.length) {
      list.innerHTML = '<div class="empty-state">Você ainda não participa de nenhuma campanha.</div>';
      return;
    }

    campaigns.forEach(member => {
      const campaign = member.oneshots;
      const card = document.createElement("article");
      card.className = "campaign-card";

      const role = document.createElement("span");
      role.className = "role-tag";
      role.textContent = member.role === "master" ? "MESTRE" : "JOGADOR";

      const title = document.createElement("h3");
      title.textContent = campaign.name;

      const description = document.createElement("p");
      description.textContent = campaign.description || "Sem descrição.";

      const button = document.createElement("button");
      button.className = "secondary";
      button.textContent = "Abrir mesa";
      button.onclick = () => openCampaign(campaign, member.role);

      card.append(role, title, description, button);
      list.append(card);
    });
  }

  $("#create-campaign-form").onsubmit = async event => {
    event.preventDefault();

    const name = $("#campaign-name").value.trim();
    const description = $("#campaign-description").value.trim();

    const { data, error } = await db.rpc("create_oneshot", {
      p_name: name,
      p_description: description,
      p_invite_code: generateInviteCode()
    });

    if (error) {
      alert("Erro ao criar campanha: " + error.message);
      return;
    }

    const { data: campaign, error: fetchError } = await db
      .from("oneshots")
      .select("*")
      .eq("id", data)
      .single();

    if (fetchError) {
      alert(fetchError.message);
      return;
    }

    event.target.reset();
    await loadCampaigns();
    openCampaign(campaign, "master");
  };

  $("#join-campaign-form").onsubmit = async event => {
    event.preventDefault();

    const code = $("#invite-code").value.trim().toUpperCase();

    const { data, error } = await db.rpc("join_oneshot", { code });

    if (error) {
      alert("Não foi possível entrar: " + error.message);
      return;
    }

    const { data: campaign, error: fetchError } = await db
      .from("oneshots")
      .select("*")
      .eq("id", data)
      .single();

    if (fetchError) {
      alert(fetchError.message);
      return;
    }

    event.target.reset();
    await loadCampaigns();
    openCampaign(campaign, "player");
  };

  // ABRIR CAMPANHA

  async function openCampaign(campaign, role) {
    currentCampaign = campaign;
    currentRole = role;
    selectedCharacter = null;

    $("#sheets-section").classList.add("hidden");
    $("#campaigns-section").classList.add("hidden");
    $("#campaign-view").classList.remove("hidden");

    $("#campaign-title").textContent = campaign.name;
    $("#campaign-description-view").textContent = campaign.description || "";

    $("#campaign-role").textContent =
      role === "master" ? "MESA DO MESTRE" : "ÁREA DO JOGADOR";

    $("#master-panel").classList.toggle("hidden", role !== "master");
    $("#player-panel").classList.toggle("hidden", role !== "player");
    $("#campaign-dice-panel").classList.toggle("hidden", role !== "player");

    if (role === "master") {
      $("#campaign-invite-code").textContent = campaign.invite_code;
      await loadPlayersAndRolls();
    } else {
      await loadCharacterChoices();
    }
  }

  $("#back-button").onclick = async () => {
    $("#campaign-view").classList.add("hidden");
    showTab("campaigns");
    await loadCampaigns();
  };

  $("#copy-invite").onclick = async () => {
    try {
      await navigator.clipboard.writeText($("#campaign-invite-code").textContent);
      $("#copy-invite").textContent = "Copiado!";
    } catch {
      alert("Não foi possível copiar automaticamente.");
    }
  };

  // VINCULAR FICHA À CAMPANHA

  async function loadCharacterChoices() {
    const select = $("#campaign-character-select");
    select.innerHTML = "";

    if (!myCharacters.length) {
      select.innerHTML = '<option value="">Crie uma ficha na aba Fichas</option>';
      $("#link-character").disabled = true;
    } else {
      $("#link-character").disabled = false;

      myCharacters.forEach(character => {
        const option = document.createElement("option");
        option.value = character.id;
        option.textContent = character.data.name || "Personagem sem nome";
        select.append(option);
      });
    }

    const { data, error } = await db
      .from("oneshot_members")
      .select("character_id")
      .eq("oneshot_id", currentCampaign.id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      $("#linked-character-status").textContent = error.message;
      return;
    }

    if (data?.character_id) {
      select.value = data.character_id;
      await displayLinkedCharacter(data.character_id);
    } else {
      $("#linked-character-status").textContent = "Nenhuma ficha vinculada ainda.";
      $("#campaign-character-card").innerHTML = "";
    }
  }

  $("#link-character").onclick = async () => {
    const id = $("#campaign-character-select").value;
    if (!id) return;

    const { error } = await db.rpc("select_character_for_oneshot", {
      p_oneshot_id: currentCampaign.id,
      p_character_id: id
    });

    if (error) {
      $("#linked-character-status").textContent = error.message;
      return;
    }

    $("#linked-character-status").textContent = "Ficha vinculada à campanha.";
    await displayLinkedCharacter(id);
  };

  async function displayLinkedCharacter(id) {
    const character = myCharacters.find(item => item.id === id);

    if (!character) {
      $("#campaign-character-card").innerHTML =
        '<div class="empty-state">Ficha vinculada não encontrada na sua lista.</div>';
      selectedCharacter = null;
      return;
    }

    selectedCharacter = character;

    const data = character.data;

    $("#campaign-character-card").innerHTML = `
      <div class="character-summary">
        <strong>${escapeHtml(data.name || "Personagem")}</strong><br>
        Profissão: ${escapeHtml(data.profession || "—")}<br>
        PV: ${escapeHtml(data.pv_current ?? "—")} / ${Number(data.vigor || 1) * 10}<br>
        Determinação: ${escapeHtml(data.det_current ?? "—")} / ${Number(data.wisdom || 1) * 10}<br>
        Força ${escapeHtml(data.strength)} ·
        Sabedoria ${escapeHtml(data.wisdom)} ·
        Vigor ${escapeHtml(data.vigor)} ·
        Agilidade ${escapeHtml(data.agility)}
      </div>`;
  }

  // ESCUDO DO MESTRE

  async function loadPlayersAndRolls() {
    const list = $("#player-list");
    list.innerHTML = "";

    const { data, error } = await db
      .from("oneshot_members")
      .select("user_id,role,character_id")
      .eq("oneshot_id", currentCampaign.id);

    if (error) {
      list.textContent = error.message;
      return;
    }

    for (const member of data || []) {
      const row = document.createElement("div");
      row.className = "player-row";

      const name = document.createElement("strong");
      name.textContent = member.user_id === user.id
        ? "Você (Mestre)"
        : "Jogador " + member.user_id.slice(0, 8);

      const role = document.createElement("span");
      role.textContent = member.role === "master" ? "MESTRE" : "JOGADOR";

      row.append(name, role);

      if (member.character_id) {
        const { data: character } = await db
          .from("characters")
          .select("date")
          .eq("id", member.character_id)
          .maybeSingle();

        const characterName = document.createElement("span");
        characterName.textContent =
          "Personagem: " + (character?.date?.name || "Sem nome");

        row.append(characterName);
      } else if (member.role === "player") {
        const noCharacter = document.createElement("span");
        noCharacter.textContent = "Sem ficha vinculada";
        row.append(noCharacter);
      }

      list.append(row);
    }

    await loadRollHistory();
  }

  async function loadRollHistory() {
    const history = $("#roll-history");
    history.innerHTML = "";

    const { data, error } = await db
      .from("dice_rolls")
      .select("user_id,character_id,attribute,dice_results,total,difficulty,success,created_at")
      .eq("oneshot_id", currentCampaign.id)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      history.textContent = error.message;
      return;
    }

    if (!data?.length) {
      history.innerHTML = '<div class="empty-state">Nenhuma rolagem registrada nesta campanha.</div>';
      return;
    }

    data.forEach(roll => {
      const entry = document.createElement("div");
      entry.className = "roll-entry";

      const playerName = roll.user_id === user.id
        ? "Mestre"
        : "Jogador " + roll.user_id.slice(0, 8);

      entry.innerHTML = `
        <strong>${roll.success ? "SUCESSO" : "FALHA"} — ${escapeHtml(attributeNames[roll.attribute] || roll.attribute)}</strong><br>
        ${escapeHtml((roll.dice_results || []).join(" + "))} = ${escapeHtml(roll.total)} · DT ${escapeHtml(roll.difficulty)}
        <small>${playerName} · ${new Date(roll.created_at).toLocaleString("pt-BR")}</small>
      `;

      history.append(entry);
    });
  }

  // ROLAGEM DE DADOS

  $("#roll-dice").onclick = async () => {
    if (!selectedCharacter) {
      alert("Vincule uma ficha à campanha antes de rolar.");
      return;
    }

    const attribute = $("#dice-attribute").value;
    const difficulty = Number($("#dice-difficulty").value);
    const count = Number(selectedCharacter.data[attribute]);

    if (
      !Number.isInteger(count) || count < 1 || count > 3 ||
      !Number.isInteger(difficulty) || difficulty < 1
    ) {
      alert("Confira o atributo e a DT.");
      return;
    }

    const dice = Array.from(
      { length: count },
      () => Math.floor(Math.random() * 6) + 1
    );

    const total = dice.reduce((sum, value) => sum + value, 0);
    const success = total >= difficulty;

    const result = $("#dice-result");
    result.className = "dice-result " + (success ? "success" : "failure");

    result.innerHTML = `
      <strong>${success ? "SUCESSO!" : "FALHA!"}</strong>
      <span>${attributeNames[attribute]} — ${count}d6</span>
      <p>Resultado: ${dice.join(" + ")} = ${total}</p>
      <p>DT: ${difficulty}</p>
    `;

    const { error } = await db
      .from("dice_rolls")
      .insert({
        oneshot_id: currentCampaign.id,
        user_id: user.id,
        character_id: selectedCharacter.id,
        attribute,
        dice_results: dice,
        total,
        difficulty,
        success
      });

    if (error) {
      alert("Rolagem feita, mas não foi registrada no histórico: " + error.message);
    }
  };

  // RESTAURAR SESSÃO

  async function initialize() {
    if (!db) {
      authMessage("Configure o config.js com os dados do Supabase.");
      return;
    }

    const { data, error } = await db.auth.getSession();

    if (error) {
      authMessage(error.message);
      return;
    }

    if (data.session) {
      user = data.session.user;
      showDashboard();
      await loadCharacters();
      await loadCampaigns();
    }
  }

  initialize();
})();