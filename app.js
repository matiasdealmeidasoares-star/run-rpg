
(() => {
  const $ = (selector) => document.querySelector(selector);

  const config = window.RUN_CONFIG || {};
  const db = config.SUPABASE_URL && config.SUPABASE_ANON_KEY
    ? supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY)
    : null;

  let user = null;
  let currentCampaign = null;
  let currentRole = null;
  let currentCharacterId = null;
  let characters = [];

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

  const usernameEmail = (username) =>
    username.trim().toLowerCase() + "@run.local";

  function message(text) {
    $("#auth-message").textContent = text;
  }

  function notify(text) {
    alert(text);
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function showDashboard() {
    $("#auth-screen").classList.add("hidden");
    $("#dashboard").classList.remove("hidden");
    $("#logout").classList.remove("hidden");
    $("#username-display").textContent =
      user.user_metadata?.username || "Jogador";
  }

  // --------------------------------------------------
  // ESTRUTURA DAS ABAS
  // --------------------------------------------------

  function prepareDashboard() {
    const dashboard = $("#dashboard");

    const tabs = document.createElement("nav");
    tabs.className = "dashboard-tabs";
    tabs.innerHTML = `
      <button type="button" id="sheets-tab" class="tab active">Fichas</button>
      <button type="button" id="campaigns-tab" class="tab">Campanhas</button>
    `;

    const sheetsSection = document.createElement("section");
    sheetsSection.id = "sheets-section";
    sheetsSection.innerHTML = `
      <div class="page-heading">
        <div>
          <span class="eyebrow">SEUS PERSONAGENS</span>
          <h1>MINHAS FICHAS</h1>
        </div>
        <button type="button" id="new-sheet" class="primary">+ Criar ficha</button>
      </div>
      <p class="muted">
        Você pode manter até 3 fichas. Elas ficam salvas na sua conta
        e podem ser usadas em diferentes campanhas.
      </p>
      <div id="sheet-list" class="campaign-list"></div>
      <div id="sheet-editor" class="hidden"></div>
    `;

    const createGrid = $(".create-grid");
    const campaignList = $(".campaign-section");

    dashboard.insertBefore(tabs, createGrid);
    dashboard.insertBefore(sheetsSection, createGrid);

    // O formulário de personagem passa a ser independente das campanhas.
    const characterPanel = $("#character-panel");
    if (characterPanel) {
      $("#sheet-editor").appendChild(characterPanel);
      characterPanel.classList.remove("hidden");
    }

    $("#sheets-tab").onclick = () => showTab("sheets");
    $("#campaigns-tab").onclick = () => showTab("campaigns");

    $("#new-sheet").onclick = () => createCharacter();

    $("#back-button").onclick = async () => {
      $("#campaign-view").classList.add("hidden");
      $("#campaign-list").parentElement.classList.remove("hidden");
      $(".create-grid").classList.remove("hidden");
      $(".page-heading").classList.remove("hidden");
      showTab("campaigns");
      await loadCampaigns();
    };

    // O painel original da ficha não deve aparecer dentro da campanha.
    $("#character-panel")?.classList.add("hidden");

    const campaignView = $("#campaign-view");
    if (campaignView) {
      const playerPanel = document.createElement("section");
      playerPanel.id = "campaign-player-panel";
      playerPanel.className = "panel hidden";
      playerPanel.innerHTML = `
        <h2>Sua personagem nesta campanha</h2>
        <label>
          Escolher ficha
          <select id="campaign-character-select"></select>
        </label>
        <button type="button" id="select-campaign-character" class="primary">
          Usar esta ficha
        </button>
        <div id="campaign-roll-result" class="dice-result">
          Selecione uma ficha para rolar dados.
        </div>
        <h3>Histórico de rolagens</h3>
        <div id="campaign-roll-history"></div>
      `;
      campaignView.appendChild(playerPanel);

      $("#select-campaign-character").onclick = selectCampaignCharacter;
    }

    showTab("sheets");
  }

  function showTab(tab) {
    const sheets = tab === "sheets";

    $("#sheets-section").classList.toggle("hidden", !sheets);
    $(".create-grid").classList.toggle("hidden", sheets);
    $(".campaign-section").classList.toggle("hidden", sheets);
    $("#campaign-view").classList.add("hidden");
    $(".page-heading").classList.toggle("hidden", sheets);

    $("#sheets-tab").classList.toggle("active", sheets);
    $("#campaigns-tab").classList.toggle("active", !sheets);

    if (sheets) {
      loadCharacters();
    }
  }

  // --------------------------------------------------
  // LOGIN E CADASTRO
  // --------------------------------------------------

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

  $("#register-form").onsubmit = async (event) => {
    event.preventDefault();
    if (!db) return message("Configure o config.js primeiro.");

    const username = $("#register-username").value.trim();
    const password = $("#register-password").value;

    if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) {
      return message("Username inválido.");
    }

    const { data, error } = await db.auth.signUp({
      email: usernameEmail(username),
      password,
      options: { data: { username } }
    });

    if (error) return message(error.message);

    if (!data.session) {
      return message(
        "Conta criada. Desative a confirmação de email no Supabase e entre."
      );
    }

    user = data.user;
    showDashboard();
    prepareDashboard();
    await loadCharacters();
    await loadCampaigns();
  };

  $("#login-form").onsubmit = async (event) => {
    event.preventDefault();
    if (!db) return message("Configure o config.js primeiro.");

    const username = $("#login-username").value.trim();
    const password = $("#login-password").value;

    const { data, error } = await db.auth.signInWithPassword({
      email: usernameEmail(username),
      password
    });

    if (error) return message("Username ou senha incorretos.");

    user = data.user;
    showDashboard();
    prepareDashboard();
    await loadCharacters();
    await loadCampaigns();
  };

  $("#logout").onclick = async () => {
    await db.auth.signOut();
    location.reload();
  };

  // --------------------------------------------------
  // FICHAS PESSOAIS
  // --------------------------------------------------

  async function loadCharacters() {
    const list = $("#sheet-list");
    if (!list) return;

    const { data, error } = await db
      .from("characters")
      .select("id, data, created_at, updated_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true });

    if (error) {
      list.textContent = "Erro ao carregar fichas: " + error.message;
      return;
    }

    characters = data || [];
    renderCharacters();
  }

  function renderCharacters() {
    const list = $("#sheet-list");
    list.innerHTML = "";

    if (characters.length === 0) {
      list.textContent = "Você ainda não criou nenhuma ficha.";
    }

    characters.forEach(character => {
      const info = character.data || {};
      const card = document.createElement("article");
      card.className = "campaign-card";

      const title = document.createElement("h3");
      title.textContent = info.name || "Personagem sem nome";

      const profession = document.createElement("p");
      profession.textContent = info.profession || "Profissão não definida";

      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "secondary";
      edit.textContent = "Editar ficha";
      edit.onclick = () => editCharacter(character);

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "secondary";
      remove.textContent = "Excluir";
      remove.style.marginLeft = "8px";
      remove.onclick = () => deleteCharacter(character.id);

      card.append(title, profession, edit, remove);
      list.appendChild(card);
    });

    $("#new-sheet").disabled = characters.length >= 3;
    $("#new-sheet").textContent = characters.length >= 3
      ? "Limite de 3 fichas atingido"
      : "+ Criar ficha";
  }

  async function createCharacter() {
    if (characters.length >= 3) {
      return notify("Você já possui 3 fichas.");
    }

    const { data, error } = await db
      .from("characters")
      .insert({
        user_id: user.id,
        data: {}
      })
      .select("id, data, created_at, updated_at")
      .single();

    if (error) {
      return notify("Erro ao criar ficha: " + error.message);
    }

    characters.push(data);
    editCharacter(data);
    renderCharacters();
  }

  function editCharacter(character) {
    currentCharacterId = character.id;

    const editor = $("#sheet-editor");
    editor.classList.remove("hidden");

    $("#character-panel").classList.remove("hidden");

    fillCharacter(character.data || {});
    $("#save-status").textContent = "Não salvo";

    editor.scrollIntoView({ behavior: "smooth" });
  }

  async function deleteCharacter(id) {
    const used = await db
      .from("oneshot_members")
      .select("id")
      .eq("character_id", id)
      .limit(1);

    if (used.error) {
      return notify("Não foi possível verificar o uso da ficha: " + used.error.message);
    }

    if (used.data?.length) {
      return notify("Esta ficha está vinculada a uma campanha. Desvincule-a antes de excluir.");
    }

    if (!confirm("Tem certeza de que deseja excluir esta ficha?")) return;

    const { error } = await db
      .from("characters")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) return notify("Erro ao excluir: " + error.message);

    characters = characters.filter(character => character.id !== id);
    if (currentCharacterId === id) {
      currentCharacterId = null;
      $("#sheet-editor").classList.add("hidden");
    }

    renderCharacters();
  }

  function fillCharacter(data) {
    const form = $("#character-form");

    fields.forEach(field => {
      const input = form.elements[field];
      if (input && data[field] !== undefined) {
        input.value = data[field];
      }
    });

    updateAttributes();
  }

  function readCharacter() {
    const form = $("#character-form");
    const data = {};

    fields.forEach(field => {
      const input = form.elements[field];
      if (!input) return;

      data[field] = input.type === "number"
        ? Number(input.value || 0)
        : input.value.trim();
    });

    return data;
  }

  function updateAttributes() {
    const form = $("#character-form");
    if (!form) return false;

    const strength = Number(form.elements.strength.value);
    const wisdom = Number(form.elements.wisdom.value);
    const vigor = Number(form.elements.vigor.value);
    const agility = Number(form.elements.agility.value);

    const used = strength + wisdom + vigor + agility - 4;

    $("#attribute-counter").textContent =
      `Pontos extras: ${used}/4`;

    $("#pv-maximum").textContent = `Máximo: ${vigor * 10}`;
    $("#det-maximum").textContent = `Máximo: ${wisdom * 10}`;

    form.elements.pv_current.max = vigor * 10;
    form.elements.det_current.max = wisdom * 10;

    return used === 4 &&
      [strength, wisdom, vigor, agility].every(value =>
        Number.isInteger(value) && value >= 1 && value <= 3
      );
  }

  $("#character-form").oninput = (event) => {
    if (["strength", "wisdom", "vigor", "agility"].includes(event.target.name)) {
      updateAttributes();
    }
  };

  $("#character-form").onsubmit = async (event) => {
    event.preventDefault();

    if (!currentCharacterId) {
      return notify("Selecione ou crie uma ficha primeiro.");
    }

    const characterData = readCharacter();

    if (!updateAttributes()) {
      return notify("Distribua exatamente 4 pontos extras. Cada atributo deve ficar entre 1 e 3.");
    }

    if (
      characterData.pv_current > characterData.vigor * 10 ||
      characterData.det_current > characterData.wisdom * 10
    ) {
      return notify("PV e Determinação atuais não podem ultrapassar seus máximos.");
    }

    $("#save-status").textContent = "Salvando...";

    const { error } = await db
      .from("characters")
      .update({
        data: characterData,
        updated_at: new Date().toISOString()
      })
      .eq("id", currentCharacterId)
      .eq("user_id", user.id);

    if (error) {
      $("#save-status").textContent = "Erro ao salvar";
      return notify("Erro ao salvar ficha: " + error.message);
    }

    $("#save-status").textContent = "Ficha salva!";
    await loadCharacters();
  };

  // --------------------------------------------------
  // CAMPANHAS
  // --------------------------------------------------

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
      .select("role, oneshots(id,name,description,invite_code)")
      .eq("user_id", user.id);

    const list = $("#campaign-list");
    list.innerHTML = "";

    if (error) {
      list.textContent = error.message;
      return;
    }

    if (!data?.length) {
      list.textContent = "Você ainda não participa de nenhuma campanha.";
      return;
    }

    data.forEach(member => {
      const campaign = member.oneshots;
      if (!campaign) return;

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
      button.type = "button";
      button.className = "secondary";
      button.textContent = "Abrir mesa";
      button.onclick = () => openCampaign(campaign, member.role);

      card.append(role, title, description, button);
      list.appendChild(card);
    });
  }

  $("#create-campaign-form").onsubmit = async (event) => {
    event.preventDefault();

    const name = $("#campaign-name").value.trim();
    const description = $("#campaign-description").value.trim();
    const inviteCode = generateInviteCode();

    const { data, error } = await db
      .from("oneshots")
      .insert({
        name,
        description,
        invite_code: inviteCode,
        master_id: user.id
      })
      .select()
      .single();

    if (error) {
      return notify("Erro ao criar campanha: " + error.message);
    }

    const { error: memberError } = await db
      .from("oneshot_members")
      .insert({
        oneshot_id: data.id,
        user_id: user.id,
        role: "master"
      });

    if (memberError) {
      return notify(
        "A campanha foi criada, mas não foi possível registrar o mestre: " +
        memberError.message
      );
    }

    event.target.reset();
    await loadCampaigns();
    openCampaign(data, "master");
  };

  $("#join-campaign-form").onsubmit = async (event) => {
    event.preventDefault();

    const code = $("#invite-code").value.trim();

    const { data, error } = await db.rpc("join_oneshot", { code });

    if (error) {
      return notify("Não foi possível entrar: " + error.message);
    }

    const { data: campaign, error: campaignError } = await db
      .from("oneshots")
      .select("*")
      .eq("id", data)
      .single();

    if (campaignError) return notify(campaignError.message);

    event.target.reset();
    await loadCampaigns();
    openCampaign(campaign, "player");
  };

  async function openCampaign(campaign, role) {
    currentCampaign = campaign;
    currentRole = role;

    $("#campaign-view").classList.remove("hidden");
    $("#campaign-list").parentElement.classList.add("hidden");
    $(".create-grid").classList.add("hidden");
    $(".page-heading").classList.add("hidden");
    $("#sheets-section").classList.add("hidden");

    $("#campaign-title").textContent = campaign.name;
    $("#campaign-description-view").textContent = campaign.description || "";
    $("#campaign-role").textContent =
      role === "master" ? "MESA DO MESTRE" : "ÁREA DO JOGADOR";

    $("#master-panel").classList.toggle("hidden", role !== "master");
    $("#campaign-player-panel").classList.toggle("hidden", role === "master");

    if (role === "master") {
      $("#campaign-invite-code").textContent = campaign.invite_code;
      await loadPlayers();
      await loadRollHistory();
    } else {
      await loadCampaignCharacterOptions();
      await loadRollHistory();
    }
  }

  $("#copy-invite").onclick = async () => {
    await navigator.clipboard.writeText($("#campaign-invite-code").textContent);
    $("#copy-invite").textContent = "Copiado!";
  };

  // --------------------------------------------------
  // FICHA VINCULADA À CAMPANHA
  // --------------------------------------------------

  async function loadCampaignCharacterOptions() {
    await loadCharacters();

    const select = $("#campaign-character-select");
    select.innerHTML = "";

    if (!characters.length) {
      select.add(new Option("Crie uma ficha primeiro", ""));
      $("#select-campaign-character").disabled = true;
      return;
    }

    $("#select-campaign-character").disabled = false;

    select.add(new Option("Selecione uma ficha", ""));

    characters.forEach(character => {
      select.add(new Option(
        character.data?.name || "Personagem sem nome",
        character.id
      ));
    });

    const { data: member } = await db
      .from("oneshot_members")
      .select("character_id")
      .eq("oneshot_id", currentCampaign.id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (member?.character_id) {
      select.value = member.character_id;
    }
  }

  async function selectCampaignCharacter() {
    const characterId = $("#campaign-character-select").value;

    if (!characterId) {
      return notify("Selecione uma ficha.");
    }

    const { error } = await db.rpc("select_character_for_oneshot", {
      p_oneshot_id: currentCampaign.id,
      p_character_id: characterId
    });

    if (error) {
      return notify("Erro ao vincular ficha: " + error.message);
    }

    notify("Ficha vinculada à campanha!");
    await loadRollHistory();
  }

  // --------------------------------------------------
  // ESCUDO DO MESTRE
  // --------------------------------------------------

  async function loadPlayers() {
    const { data, error } = await db
      .from("oneshot_members")
      .select("user_id, role, character_id")
      .eq("oneshot_id", currentCampaign.id);

    const list = $("#player-list");
    list.innerHTML = "";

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
          .select("data")
          .eq("id", member.character_id)
          .maybeSingle();

        const characterName = document.createElement("span");
        characterName.textContent = character?.data?.name
          ? "Personagem: " + character.data.name
          : "Ficha vinculada";
        row.append(characterName);
      } else if (member.role === "player") {
        const noCharacter = document.createElement("span");
        noCharacter.textContent = "Nenhuma ficha selecionada.";
        row.append(noCharacter);
      }

      list.appendChild(row);
    }
  }

  // --------------------------------------------------
  // ROLAGENS D6 E HISTÓRICO
  // --------------------------------------------------

  $("#roll-dice").onclick = async () => {
    if (!currentCampaign || currentRole !== "player") {
      return notify("Abra uma campanha como jogador para rolar dados.");
    }

    const selectedCharacter = $("#campaign-character-select")?.value;
    if (!selectedCharacter) {
      return notify("Vincule uma ficha à campanha antes de rolar.");
    }

    const attribute = $("#dice-attribute").value;
    const difficulty = Number($("#dice-difficulty").value);

    const character = characters.find(item => item.id === selectedCharacter);
    if (!character) return notify("Ficha não encontrada.");

    const count = Number(character.data?.[attribute]);

    if (!Number.isInteger(count) || count < 1 || count > 3) {
      return notify("Atributo inválido.");
    }

    if (!Number.isInteger(difficulty) || difficulty < 1) {
      return notify("Informe uma DT válida.");
    }

    const dice = Array.from(
      { length: count },
      () => Math.floor(Math.random() * 6) + 1
    );

    const total = dice.reduce((sum, value) => sum + value, 0);
    const success = total >= difficulty;

    const { error } = await db.from("dice_rolls").insert({
      oneshot_id: currentCampaign.id,
      user_id: user.id,
      character_id: selectedCharacter,
      attribute,
      dice_results: dice,
      total,
      difficulty,
      success
    });

    if (error) {
      return notify("A rolagem aconteceu, mas não foi registrada: " + error.message);
    }

    const result = $("#campaign-roll-result");
    result.className = "dice-result " + (success ? "success" : "failure");
    result.textContent =
      `${success ? "SUCESSO!" : "FALHA!"} — ${attributeNames[attribute]}: ` +
      `${dice.join(" + ")} = ${total} | DT ${difficulty}`;

    await loadRollHistory();
  };

  async function loadRollHistory() {
    const history = currentRole === "master"
      ? $("#player-list")
      : $("#campaign-roll-history");

    if (!history) return;

    const { data, error } = await db
      .from("dice_rolls")
      .select("user_id, character_id, attribute, dice_results, total, difficulty, success, created_at")
      .eq("oneshot_id", currentCampaign.id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      const warning = document.createElement("p");
      warning.className = "muted";
      warning.textContent = "Não foi possível carregar o histórico: " + error.message;
      history.appendChild(warning);
      return;
    }

    let container = $("#campaign-roll-history");

    if (currentRole === "master") {
      container = $("#master-roll-history");

      if (!container) {
        container = document.createElement("div");
        container.id = "master-roll-history";
        container.innerHTML = "<h3>Histórico de rolagens</h3>";
        $("#master-panel").appendChild(container);
      }
    }

    container.innerHTML = "<h3>Histórico de rolagens</h3>";

    if (!data?.length) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "Nenhuma rolagem registrada ainda.";
      container.appendChild(empty);
      return;
    }

    data.forEach(roll => {
      const row = document.createElement("div");
      row.className = "player-row";

      const title = document.createElement("strong");
      title.textContent =
        `${attributeNames[roll.attribute] || roll.attribute}: ` +
        `${(roll.dice_results || []).join(" + ")} = ${roll.total}`;

      const details = document.createElement("span");
      details.textContent =
        `${roll.success ? "SUCESSO" : "FALHA"} · DT ${roll.difficulty} · ` +
        `Jogador ${roll.user_id.slice(0, 8)}`;

      row.append(title, details);
      container.appendChild(row);
    });
  }

  // --------------------------------------------------
  // RESTAURAR SESSÃO
  // --------------------------------------------------

  async function initialize() {
    if (!db) {
      message("Configure o config.js com os dados do Supabase.");
      return;
    }

    const { data, error } = await db.auth.getSession();

    if (error) {
      message(error.message);
      return;
    }

    if (data.session) {
      user = data.session.user;
      showDashboard();
      prepareDashboard();
      await loadCharacters();
      await loadCampaigns();
    }
  }

  initialize();
})();
