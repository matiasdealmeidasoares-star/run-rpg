
(() => {
  "use strict";

  // ==================================================
  // CONFIGURAÇÃO
  // ==================================================

  const $ = (selector) => document.querySelector(selector);

  const config = window.RUN_CONFIG || {};

  const db = config.SUPABASE_URL && config.SUPABASE_ANON_KEY
    ? supabase.createClient(
        config.SUPABASE_URL,
        config.SUPABASE_ANON_KEY
      )
    : null;

  let user = null;
  let currentCampaign = null;
  let currentRole = null;
  let currentCharacterId = null;
  let characters = [];
  let campaignMember = null;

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

  function notify(text) {
    alert(text);
  }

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
    const sheets = tab === "sheets";

    $("#sheets-section").classList.toggle("hidden", !sheets);
    $("#campaigns-section").classList.toggle("hidden", sheets);
    $("#campaign-view").classList.add("hidden");

    document.querySelectorAll(".dashboard-tab").forEach(button => {
      button.classList.toggle("active", button.dataset.tab === tab);
    });

    if (sheets) {
      loadCharacters();
    } else {
      loadCampaigns();
    }
  }

  // ==================================================
  // ABAS
  // ==================================================

  document.querySelectorAll(".dashboard-tab").forEach(button => {
    button.addEventListener("click", () => {
      showTab(button.dataset.tab);
    });
  });

  // ==================================================
  // LOGIN E CADASTRO
  // ==================================================

  $("#login-tab").onclick = () => {
    $("#login-form").classList.remove("hidden");
    $("#register-form").classList.add("hidden");

    $("#login-tab").classList.add("active");
    $("#register-tab").classList.remove("active");

    authMessage("");
  };

  $("#register-tab").onclick = () => {
    $("#register-form").classList.remove("hidden");
    $("#login-form").classList.add("hidden");

    $("#register-tab").classList.add("active");
    $("#login-tab").classList.remove("active");

    authMessage("");
  };

  $("#register-form").onsubmit = async (event) => {
    event.preventDefault();

    if (!db) {
      return authMessage("Configure o config.js primeiro.");
    }

    const username = $("#register-username").value.trim();
    const password = $("#register-password").value;

    if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) {
      return authMessage("Username inválido.");
    }

    const { data, error } = await db.auth.signUp({
      email: usernameEmail(username),
      password,
      options: {
        data: { username }
      }
    });

    if (error) {
      return authMessage(error.message);
    }

    if (!data.session) {
      return authMessage(
        "Conta criada! Faça login. Se necessário, desative a confirmação de email no Supabase."
      );
    }

    user = data.user;
    await enterDashboard();
  };

  $("#login-form").onsubmit = async (event) => {
    event.preventDefault();

    if (!db) {
      return authMessage("Configure o config.js primeiro.");
    }

    const username = $("#login-username").value.trim();
    const password = $("#login-password").value;

    const { data, error } = await db.auth.signInWithPassword({
      email: usernameEmail(username),
      password
    });

    if (error) {
      return authMessage("Username ou senha incorretos.");
    }

    user = data.user;
    await enterDashboard();
  };

  async function enterDashboard() {
    showDashboard();
    showTab("sheets");
    await loadCampaigns();
  }

  $("#logout").onclick = async () => {
    if (!db) return;

    const { error } = await db.auth.signOut();

    if (error) {
      return notify("Erro ao sair: " + error.message);
    }

    location.reload();
  };

  // ==================================================
  // FICHAS PESSOAIS
  // ==================================================

  $("#new-character").onclick = createCharacter;

  $("#cancel-character").onclick = () => {
    $("#character-editor").classList.add("hidden");
    currentCharacterId = null;
  };

  async function loadCharacters() {
    const list = $("#character-list");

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
    const list = $("#character-list");
    list.innerHTML = "";

    if (characters.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "Você ainda não criou nenhuma ficha.";
      list.appendChild(empty);
    }

    characters.forEach(character => {
      const info = character.data || {};

      const card = document.createElement("article");
      card.className = "character-card";

      const title = document.createElement("h3");
      title.textContent = info.name || "Personagem sem nome";

      const profession = document.createElement("p");
      profession.textContent =
        info.profession || "Profissão não definida";

      const actions = document.createElement("div");
      actions.className = "card-actions";

      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "secondary";
      edit.textContent = "Editar";
      edit.onclick = () => editCharacter(character);

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "secondary";
      remove.textContent = "Excluir";
      remove.onclick = () => deleteCharacter(character.id);

      actions.append(edit, remove);
      card.append(title, profession, actions);
      list.appendChild(card);
    });

    const newButton = $("#new-character");

    newButton.disabled = characters.length >= 3;
    newButton.textContent = characters.length >= 3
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
    renderCharacters();
    editCharacter(data);
  }

  function editCharacter(character) {
    currentCharacterId = character.id;

    const form = $("#character-form");
    form.reset();

    const defaults = {
      strength: 1,
      wisdom: 1,
      vigor: 1,
      agility: 1,
      pv_current: 10,
      det_current: 10
    };

    Object.entries(defaults).forEach(([key, value]) => {
      form.elements[key].value = value;
    });

    const data = character.data || {};

    fields.forEach(field => {
      const input = form.elements[field];

      if (input && data[field] !== undefined) {
        input.value = data[field];
      }
    });

    updateAttributes();

    $("#editor-title").textContent =
      data.name ? "Editar ficha" : "Nova ficha";

    $("#save-status").textContent = "Não salvo";
    $("#character-editor").classList.remove("hidden");

    $("#character-editor").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  async function deleteCharacter(id) {
    const { data: used, error: usedError } = await db
      .from("oneshot_members")
      .select("id")
      .eq("character_id", id)
      .limit(1);

    if (usedError) {
      return notify(
        "Não foi possível verificar o uso da ficha: " +
        usedError.message
      );
    }

    if (used?.length) {
      return notify(
        "Esta ficha está vinculada a uma campanha. Desvincule-a antes de excluir."
      );
    }

    if (!confirm("Tem certeza de que deseja excluir esta ficha?")) {
      return;
    }

    const { error } = await db
      .from("characters")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      return notify("Erro ao excluir: " + error.message);
    }

    characters = characters.filter(item => item.id !== id);

    if (currentCharacterId === id) {
      currentCharacterId = null;
      $("#character-editor").classList.add("hidden");
    }

    renderCharacters();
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
    if (
      ["strength", "wisdom", "vigor", "agility"]
        .includes(event.target.name)
    ) {
      updateAttributes();
    }
  };

  $("#character-form").onsubmit = async (event) => {
    event.preventDefault();

    if (!currentCharacterId) {
      return notify("Selecione ou crie uma ficha primeiro.");
    }

    const characterData = readCharacter();

    if (!characterData.name) {
      return notify("Informe o nome do personagem.");
    }

    if (!updateAttributes()) {
      return notify(
        "Distribua exatamente 4 pontos extras. Cada atributo deve ficar entre 1 e 3."
      );
    }

    if (
      characterData.pv_current < 0 ||
      characterData.pv_current > characterData.vigor * 10 ||
      characterData.det_current < 0 ||
      characterData.det_current > characterData.wisdom * 10
    ) {
      return notify(
        "PV e Determinação atuais não podem ultrapassar seus máximos ou ser negativos."
      );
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

  // ==================================================
  // CAMPANHAS
  // ==================================================

  function generateInviteCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const values = crypto.getRandomValues(new Uint8Array(6));

    return Array.from(values, value =>
      chars[value % chars.length]
    ).join("");
  }

  async function loadCampaigns() {
    const list = $("#campaign-list");
    list.innerHTML = "";

    const { data, error } = await db
      .from("oneshot_members")
      .select("role, oneshots(id, name, description, invite_code)")
      .eq("user_id", user.id);

    if (error) {
      list.textContent = "Erro ao carregar campanhas: " + error.message;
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
      role.textContent =
        member.role === "master" ? "MESTRE" : "JOGADOR";

      const title = document.createElement("h3");
      title.textContent = campaign.name;

      const description = document.createElement("p");
      description.textContent =
        campaign.description || "Sem descrição.";

      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary";
      button.textContent = "Abrir mesa";
      button.onclick = () => openCampaign(campaign, member.role);

      const actions = document.createElement("div");
      actions.className = "card-actions";
      actions.appendChild(button);

      card.append(role, title, description, actions);
      list.appendChild(card);
    });
  }

  $("#create-campaign-form").onsubmit = async (event) => {
    event.preventDefault();

    const name = $("#campaign-name").value.trim();
    const description = $("#campaign-description").value.trim();

    if (!name) return notify("Informe o nome da campanha.");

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
    await openCampaign(data, "master");
  };

  $("#join-campaign-form").onsubmit = async (event) => {
    event.preventDefault();

    const code = $("#invite-code").value.trim().toUpperCase();

    const { data, error } = await db.rpc("join_oneshot", { code });

    if (error) {
      return notify("Não foi possível entrar: " + error.message);
    }

    const campaignId = typeof data === "string" ? data : data?.id;

    if (!campaignId) {
      return notify("A entrada foi processada, mas não foi possível identificar a campanha.");
    }

    const { data: campaign, error: campaignError } = await db
      .from("oneshots")
      .select("*")
      .eq("id", campaignId)
      .single();

    if (campaignError) {
      return notify(campaignError.message);
    }

    event.target.reset();

    await loadCampaigns();
    await openCampaign(campaign, "player");
  };

  // ==================================================
  // ABRIR E FECHAR CAMPANHA
  // ==================================================

  async function openCampaign(campaign, role) {
    currentCampaign = campaign;
    currentRole = role;
    campaignMember = null;

    $("#sheets-section").classList.add("hidden");
    $("#campaigns-section").classList.add("hidden");
    $("#campaign-view").classList.remove("hidden");

    document.querySelectorAll(".dashboard-tab").forEach(button => {
      button.classList.remove("active");
    });

    $("#campaign-title").textContent = campaign.name;
    $("#campaign-description-view").textContent =
      campaign.description || "";

    $("#campaign-role").textContent =
      role === "master" ? "MESA DO MESTRE" : "ÁREA DO JOGADOR";

    $("#master-panel").classList.toggle("hidden", role !== "master");
    $("#player-panel").classList.toggle("hidden", role !== "player");
    $("#campaign-dice-panel").classList.add("hidden");

    if (role === "master") {
      $("#campaign-invite-code").textContent = campaign.invite_code;

      await loadPlayers();
      await loadRollHistory();
    } else {
      await loadCampaignCharacterOptions();
    }
  }

  $("#back-button").onclick = async () => {
    currentCampaign = null;
    currentRole = null;
    campaignMember = null;

    $("#campaign-view").classList.add("hidden");
    showTab("campaigns");
  };

  $("#copy-invite").onclick = async () => {
    try {
      await navigator.clipboard.writeText(
        $("#campaign-invite-code").textContent
      );

      $("#copy-invite").textContent = "Copiado!";

      setTimeout(() => {
        $("#copy-invite").textContent = "Copiar código";
      }, 2000);
    } catch {
      notify("Não foi possível copiar o código.");
    }
  };

  // ==================================================
  // VINCULAR FICHA À CAMPANHA
  // ==================================================

  async function loadCampaignCharacterOptions() {
    await loadCharacters();

    const select = $("#campaign-character-select");
    select.innerHTML = "";

    select.add(new Option("Selecione uma ficha", ""));

    characters.forEach(character => {
      select.add(new Option(
        character.data?.name || "Personagem sem nome",
        character.id
      ));
    });

    $("#link-character").disabled = characters.length === 0;

    if (!characters.length) {
      $("#linked-character-status").textContent =
        "Você precisa criar uma ficha antes de participar.";
      $("#campaign-character-card").innerHTML = "";
      return;
    }

    const { data: member, error } = await db
      .from("oneshot_members")
      .select("character_id")
      .eq("oneshot_id", currentCampaign.id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      $("#linked-character-status").textContent =
        "Erro ao consultar sua ficha: " + error.message;
      return;
    }

    campaignMember = member;

    if (member?.character_id) {
      select.value = member.character_id;

      const character = characters.find(
        item => item.id === member.character_id
      );

      if (character) {
        showLinkedCharacter(character);
        $("#campaign-dice-panel").classList.remove("hidden");
        await loadPlayerRollHistory();
      }
    } else {
      $("#linked-character-status").textContent =
        "Você ainda não vinculou uma ficha.";
      $("#campaign-character-card").innerHTML = "";
    }
  }

  $("#link-character").onclick = selectCampaignCharacter;

  async function selectCampaignCharacter() {
    const characterId = $("#campaign-character-select").value;

    if (!characterId) {
      return notify("Selecione uma ficha.");
    }

    const ownedCharacter = characters.find(
      item => item.id === characterId
    );

    if (!ownedCharacter) {
      return notify("Essa ficha não pertence à sua conta.");
    }

    const { error } = await db.rpc("select_character_for_oneshot", {
      p_oneshot_id: currentCampaign.id,
      p_character_id: characterId
    });

    if (error) {
      return notify("Erro ao vincular ficha: " + error.message);
    }

    campaignMember = { character_id: characterId };

    showLinkedCharacter(ownedCharacter);
    $("#linked-character-status").textContent =
      "Ficha vinculada com sucesso!";

    $("#campaign-dice-panel").classList.remove("hidden");

    await loadPlayerRollHistory();
  }

  function showLinkedCharacter(character) {
    const info = character.data || {};
    const card = $("#campaign-character-card");

    card.innerHTML = `
      <div class="character-summary">
        <strong>${escapeHTML(info.name || "Personagem sem nome")}</strong>
        <br>
        Profissão: ${escapeHTML(info.profession || "Não definida")}
        <br>
        PV: ${Number(info.pv_current) || 0}/${(Number(info.vigor) || 1) * 10}
        <br>
        Determinação: ${Number(info.det_current) || 0}/${(Number(info.wisdom) || 1) * 10}
      </div>
    `;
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

  // ==================================================
  // ESCUDO DO MESTRE
  // ==================================================

  async function loadPlayers() {
    const list = $("#player-list");
    list.innerHTML = "";

    const { data, error } = await db
      .from("oneshot_members")
      .select("user_id, role, character_id")
      .eq("oneshot_id", currentCampaign.id);

    if (error) {
      list.textContent = "Erro ao carregar jogadores: " + error.message;
      return;
    }

    if (!data?.length) {
      list.textContent = "Nenhum jogador encontrado.";
      return;
    }

    for (const member of data) {
      const row = document.createElement("div");
      row.className = "player-row";

      const name = document.createElement("strong");
      name.textContent = member.user_id === user.id
        ? "Você (Mestre)"
        : "Jogador " + member.user_id.slice(0, 8);

      const role = document.createElement("span");
      role.textContent =
        member.role === "master" ? "MESTRE" : "JOGADOR";

      row.append(name, role);

      if (member.character_id) {
        const { data: character, error: characterError } = await db
          .from("characters")
          .select("data")
          .eq("id", member.character_id)
          .maybeSingle();

        const characterName = document.createElement("span");

        characterName.textContent = characterError
          ? "Ficha vinculada"
          : character?.data?.name
            ? "Personagem: " + character.data.name
            : "Ficha vinculada";

        row.appendChild(characterName);
      } else if (member.role === "player") {
        const noCharacter = document.createElement("span");
        noCharacter.textContent = "Nenhuma ficha selecionada.";
        row.appendChild(noCharacter);
      }

      list.appendChild(row);
    }
  }

  // ==================================================
  // ROLAGENS D6
  // ==================================================

  $("#roll-dice").onclick = async () => {
    if (!currentCampaign || currentRole !== "player") {
      return notify("Abra uma campanha como jogador para rolar dados.");
    }

    const selectedCharacterId =
      $("#campaign-character-select").value;

    if (!selectedCharacterId) {
      return notify("Vincule uma ficha antes de rolar.");
    }

    if (campaignMember?.character_id !== selectedCharacterId) {
      return notify("Vincule a ficha selecionada antes de rolar.");
    }

    const character = characters.find(
      item => item.id === selectedCharacterId
    );

    if (!character) {
      return notify("Ficha não encontrada.");
    }

    const attribute = $("#dice-attribute").value;
    const difficulty = Number($("#dice-difficulty").value);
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

    const { error } = await db
      .from("dice_rolls")
      .insert({
        oneshot_id: currentCampaign.id,
        user_id: user.id,
        character_id: selectedCharacterId,
        attribute,
        dice_results: dice,
        total,
        difficulty,
        success
      });

    if (error) {
      return notify(
        "A rolagem aconteceu, mas não foi registrada: " + error.message
      );
    }

    const result = $("#dice-result");

    result.className = "dice-result " +
      (success ? "success" : "failure");

    result.textContent =
      `${success ? "SUCESSO!" : "FALHA!"} — ` +
      `${attributeNames[attribute]}: ${dice.join(" + ")} = ${total} ` +
      `| DT ${difficulty}`;

    await loadPlayerRollHistory();
  };

  // ==================================================
  // HISTÓRICO DE ROLAGENS
  // ==================================================

  async function getRollHistory() {
    return await db
      .from("dice_rolls")
      .select(
        "user_id, character_id, attribute, dice_results, total, difficulty, success, created_at"
      )
      .eq("oneshot_id", currentCampaign.id)
      .order("created_at", { ascending: false })
      .limit(50);
  }

  function renderRollHistory(container, data) {
    container.innerHTML = "";

    if (!data?.length) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "Nenhuma rolagem registrada ainda.";
      container.appendChild(empty);
      return;
    }

    data.forEach(roll => {
      const row = document.createElement("div");
      row.className = "roll-entry";

      const title = document.createElement("strong");
      title.textContent =
        `${attributeNames[roll.attribute] || roll.attribute}: ` +
        `${(roll.dice_results || []).join(" + ")} = ${roll.total}`;

      const details = document.createElement("small");
      details.textContent =
        `${roll.success ? "SUCESSO" : "FALHA"} · DT ${roll.difficulty} · ` +
        `Jogador ${roll.user_id.slice(0, 8)}`;

      row.append(title, details);
      container.appendChild(row);
    });
  }

  async function loadRollHistory() {
    const container = $("#roll-history");

    const { data, error } = await getRollHistory();

    if (error) {
      container.textContent =
        "Erro ao carregar histórico: " + error.message;
      return;
    }

    renderRollHistory(container, data);
  }

  async function loadPlayerRollHistory() {
    let container = $("#player-roll-history");

    if (!container) {
      container = document.createElement("div");
      container.id = "player-roll-history";

      const heading = document.createElement("h3");
      heading.textContent = "Seu histórico de rolagens";

      $("#campaign-dice-panel").append(heading, container);
    }

    const { data, error } = await getRollHistory();

    if (error) {
      container.textContent =
        "Erro ao carregar histórico: " + error.message;
      return;
    }

    renderRollHistory(container, data);
  }

  // ==================================================
  // INICIALIZAÇÃO
  // ==================================================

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
      await enterDashboard();
    }
  }

  initialize();

})();
