(() => {
  const $ = (selector) => document.querySelector(selector);

  const config = window.RUN_CONFIG || {};
  const db = config.SUPABASE_URL && config.SUPABASE_ANON_KEY
    ? supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY)
    : null;

  let user = null;
  let currentCampaign = null;
  let currentRole = null;
  let characterId = null;

  const fields = [
    "name", "age", "profession", "personality", "history", "features",
    "strength", "wisdom", "vigor", "agility",
    "pv_current", "det_current",
    "item1", "item2", "item3", "item4", "item5", "item6",
    "weapon_primary", "weapon_secondary", "ammo", "armor",
    "injuries", "conditions", "notes"
  ];

  // LOGIN E CADASTRO

  const usernameEmail = (username) =>
    username.trim().toLowerCase() + "@run.local";

  function authMessage(message) {
    $("#auth-message").textContent = message;
  }

  function showDashboard() {
    $("#auth-screen").classList.add("hidden");
    $("#dashboard").classList.remove("hidden");
    $("#logout").classList.remove("hidden");
    $("#username-display").textContent =
      user.user_metadata?.username || "Jogador";
  }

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

    if (!db) return authMessage("Configure o config.js primeiro.");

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

    if (error) return authMessage(error.message);

    if (!data.session) {
      return authMessage(
        "Conta criada. Desative a confirmação de email no Supabase e entre."
      );
    }

    user = data.user;
    showDashboard();
    await loadCampaigns();
  };

  $("#login-form").onsubmit = async (event) => {
    event.preventDefault();

    if (!db) return authMessage("Configure o config.js primeiro.");

    const username = $("#login-username").value.trim();
    const password = $("#login-password").value;

    const { data, error } = await db.auth.signInWithPassword({
      email: usernameEmail(username),
      password
    });

    if (error) return authMessage("Username ou senha incorretos.");

    user = data.user;
    showDashboard();
    await loadCampaigns();
  };

  $("#logout").onclick = async () => {
    await db.auth.signOut();
    location.reload();
  };

  // CRIAR CÓDIGO DE CONVITE

  function generateInviteCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const values = crypto.getRandomValues(new Uint8Array(6));

    return Array.from(values, value =>
      chars[value % chars.length]
    ).join("");
  }

  // LISTAR CAMPANHAS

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

    if (!data || data.length === 0) {
      list.innerHTML = "<p class='muted'>Você ainda não participa de nenhuma oneshot.</p>";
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
      button.className = "secondary";
      button.textContent = "Abrir mesa";
      button.onclick = () => openCampaign(campaign, member.role);

      card.append(role, title, description, button);
      list.append(card);
    });
  }

  // CRIAR ONESHOT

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
      alert("Erro ao criar oneshot: " + error.message);
      return;
    }

    const { error: memberError } = await db
      .from("oneshot_members")
      .insert({
        oneshot_id: data.id,
        user_id: user.id,
        role: "master"
      });

    if (memberError) {
      alert("Erro ao registrar mestre: " + memberError.message);
      return;
    }

    event.target.reset();
    await loadCampaigns();
    openCampaign(data, "master");
  };

  // ENTRAR POR CONVITE

  $("#join-campaign-form").onsubmit = async (event) => {
    event.preventDefault();

    const code = $("#invite-code").value.trim();

    const { data, error } = await db.rpc("join_oneshot", {
      code: code
    });

    if (error) {
      alert("Não foi possível entrar: " + error.message);
      return;
    }

    const { data: campaign, error: campaignError } = await db
      .from("oneshots")
      .select("*")
      .eq("id", data)
      .single();

    if (campaignError) {
      alert(campaignError.message);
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

    $("#campaign-view").classList.remove("hidden");
    $("#campaign-list").parentElement.classList.add("hidden");
    $(".create-grid").classList.add("hidden");
    $(".page-heading").classList.add("hidden");

    $("#campaign-title").textContent = campaign.name;
    $("#campaign-description-view").textContent =
      campaign.description || "";

    $("#campaign-role").textContent =
      role === "master" ? "MESA DO MESTRE" : "ÁREA DO JOGADOR";

    $("#master-panel").classList.toggle("hidden", role !== "master");
    $("#character-panel").classList.toggle("hidden", role === "master");

    if (role === "master") {
      $("#campaign-invite-code").textContent = campaign.invite_code;
      await loadPlayers();
    } else {
      await loadCharacter();
    }
  }

  $("#back-button").onclick = async () => {
    $("#campaign-view").classList.add("hidden");
    $("#campaign-list").parentElement.classList.remove("hidden");
    $(".create-grid").classList.remove("hidden");
    $(".page-heading").classList.remove("hidden");
    await loadCampaigns();
  };

  $("#copy-invite").onclick = async () => {
    await navigator.clipboard.writeText(
      $("#campaign-invite-code").textContent
    );

    $("#copy-invite").textContent = "Copiado!";
  };

  // ESCUDO DO MESTRE

  async function loadPlayers() {
    const { data, error } = await db
      .from("oneshot_members")
      .select("user_id,role")
      .eq("oneshot_id", currentCampaign.id);

    const list = $("#player-list");
    list.innerHTML = "";

    if (error) {
      list.textContent = error.message;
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
      role.textContent = member.role === "master" ? "MESTRE" : "JOGADOR";

      row.append(name, role);

      if (member.role === "player") {
        const { data: character } = await db
          .from("characters")
          .select("data")
          .eq("oneshot_id", currentCampaign.id)
          .eq("user_id", member.user_id)
          .maybeSingle();

        const characterName = document.createElement("span");
        characterName.textContent = character?.data?.name
          ? "Personagem: " + character.data.name
          : "Ficha ainda não criada.";

        row.append(characterName);
      }

      list.append(row);
    }
  }

  // FICHA DO PERSONAGEM

  async function loadCharacter() {
    const { data, error } = await db
      .from("characters")
      .select("*")
      .eq("oneshot_id", currentCampaign.id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      alert(error.message);
      return;
    }

    if (data) {
      characterId = data.id;
      fillCharacter(data.data || {});
      return;
    }

    const { data: newCharacter, error: insertError } = await db
      .from("characters")
      .insert({
        oneshot_id: currentCampaign.id,
        user_id: user.id,
        data: {}
      })
      .select()
      .single();

    if (insertError) {
      alert(insertError.message);
      return;
    }

    characterId = newCharacter.id;
    fillCharacter({});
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

    return (
      used === 4 &&
      [strength, wisdom, vigor, agility].every(value =>
        Number.isInteger(value) && value >= 1 && value <= 3
      )
    );
  }

  $("#character-form").oninput = (event) => {
    if (["strength", "wisdom", "vigor", "agility"].includes(event.target.name)) {
      updateAttributes();
    }
  };

  $("#character-form").onsubmit = async (event) => {
    event.preventDefault();

    const data = readCharacter();

    if (!updateAttributes()) {
      alert("Distribua exatamente 4 pontos extras. Cada atributo deve ficar entre 1 e 3.");
      return;
    }

    if (data.pv_current > data.vigor * 10 ||
        data.det_current > data.wisdom * 10) {
      alert("PV e DT atuais não podem ultrapassar seus valores máximos.");
      return;
    }

    if (!characterId) return;

    $("#save-status").textContent = "Salvando...";

    const { error } = await db
      .from("characters")
      .update({
        data,
        updated_at: new Date().toISOString()
      })
      .eq("id", characterId);

    if (error) {
      $("#save-status").textContent = "Erro ao salvar";
      alert(error.message);
      return;
    }

    $("#save-status").textContent = "Ficha salva!";
  };

  // ROLAGEM DE DADOS D6

  $("#roll-dice").onclick = () => {
    const attribute = $("#dice-attribute").value;
    const difficulty = Number($("#dice-difficulty").value);

    const attributeNames = {
      strength: "Força",
      wisdom: "Sabedoria",
      vigor: "Vigor",
      agility: "Agilidade"
    };

    const count = Number(
      $("#character-form").elements[attribute].value
    );

    if (!Number.isInteger(count) || count < 1 || count > 3) {
      alert("Atributo inválido.");
      return;
    }

    if (!Number.isInteger(difficulty) || difficulty < 1) {
      alert("Informe uma DT válida.");
      return;
    }

    const dice = Array.from(
      { length: count },
      () => Math.floor(Math.random() * 6) + 1
    );

    const total = dice.reduce((sum, value) => sum + value, 0);
    const success = total >= difficulty;

    const result = $("#dice-result");

    result.className = "dice-result " +
      (success ? "success" : "failure");

    result.innerHTML = `
      <strong>${success ? "SUCESSO!" : "FALHA!"}</strong>
      <span>${attributeNames[attribute]} — ${count}d6</span>
      <p>Resultado: ${dice.join(" + ")} = ${total}</p>
      <p>DT: ${difficulty}</p>
      <p>${success
        ? "Você conseguiu alcançar a dificuldade!"
        : "Você não alcançou a dificuldade."}
      </p>
    `;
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
      await loadCampaigns();
    }
  }

  initialize();
})();