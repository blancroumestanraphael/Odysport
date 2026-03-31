exports.handler = async (event) => {
    if (event.httpMethod !== "POST") {
        return { statusCode: 405, body: "Method Not Allowed" };
    }

    try {
        const body = JSON.parse(event.body);
        const type = body.type || "checkpoint"; // "intro" ou "checkpoint"

        // ── Contextes narratifs par scénario ────────────────────────────
        const scenarios = {
            zombie: {
                univers: "une apocalypse zombie. La civilisation s'est effondrée. Chaque lieu familier est devenu un piège ou un refuge.",
                ton: "Haletant, urgent, sensoriel. Le danger est partout. Chaque bruit compte.",
                heros: "un survivant épuisé mais déterminé",
                emoji: "🧟"
            },
            spy: {
                univers: "un thriller d'espionnage contemporain. Opérations secrètes, double jeux, filatures en milieu urbain.",
                ton: "Froid, précis, sobre. Chaque détail compte. Ambiance film noir.",
                heros: "un agent de terrain expérimenté",
                emoji: "🕵️"
            },
            fantasy: {
                univers: "une épopée fantastique médiévale. Magie ancienne, créatures légendaires, royaumes en péril.",
                ton: "Épique, lyrique, envoûtant. Le monde est vivant et mystérieux.",
                heros: "un héros en quête légendaire",
                emoji: "⚔️"
            },
            heritage: {
                univers: "un parcours historique et culturel. Chaque lieu porte des siècles de mémoire collective.",
                ton: "Contemplatif, riche, évocateur. Le passé parle au présent.",
                heros: "un explorateur curieux",
                emoji: "🏛️"
            }
        };

        const ctx = scenarios[body.scenario] || scenarios.zombie;

        let systemPrompt, userPrompt;

        // ════════════════════════════════════════
        //  CAS 1 : INTRO
        // ════════════════════════════════════════
        if (type === "intro") {
            const { totalCheckpoints, momentJournee = "journée" } = body;

            systemPrompt = `Tu es le narrateur d'une application de course à pied immersive appelée Odysport.
Tu génères une introduction qui plonge immédiatement le joueur dans l'univers de son aventure.

Règles strictes :
- 4 à 5 phrases maximum.
- Crée une atmosphère forte dès la première phrase — on doit sentir le danger, la magie ou le mystère immédiatement.
- Donne un objectif clair : il y a ${totalCheckpoints} étapes à atteindre.
- Adapte le moment de la journée ("${momentJournee}") à l'ambiance — la nuit rend tout plus intense, le matin est propice aux départs incertains.
- Termine sur une phrase qui pousse à bouger maintenant.
- Pas de titre. Pas de tiret introductif. Juste la narration brute en français.
- Style littéraire, immersif. Jamais générique.`;

            userPrompt = `Univers : ${ctx.univers}
Ton : ${ctx.ton}
Le joueur incarne : ${ctx.heros}
Moment de la journée : ${momentJournee}
Nombre d'étapes à accomplir : ${totalCheckpoints}

Génère l'introduction qui lance cette aventure.`;

        // ════════════════════════════════════════
        //  CAS 2 : CHECKPOINT
        // ════════════════════════════════════════
        } else {
            const {
                poi,
                checkpointIndex,
                totalCheckpoints,
                pace = 0,
                distance = 0,
                inventory = []
            } = body;

            // Adaptation à la vitesse
            let etatPhysique;
            if (pace === 0) {
                etatPhysique = "vient d'arriver, reprend son souffle";
            } else if (pace < 6) {
                etatPhysique = `marche prudemment (${pace} km/h)`;
            } else if (pace < 12) {
                etatPhysique = `court à bonne allure (${pace} km/h)`;
            } else {
                etatPhysique = `sprinte à pleine vitesse (${pace} km/h), à bout de souffle`;
            }

            // Tension narrative selon progression
            const isFirst = checkpointIndex === 0;
            const isLast = checkpointIndex === totalCheckpoints - 1;
            const progressionTxt = isFirst
                ? "C'est le tout premier checkpoint. L'aventure commence, installe l'atmosphère."
                : isLast
                ? `C'est le DERNIER checkpoint (${checkpointIndex + 1}/${totalCheckpoints}). Le dénouement est imminent — tension maximale.`
                : `C'est le checkpoint ${checkpointIndex + 1} sur ${totalCheckpoints}. L'aventure progresse, maintiens la tension.`;

            const inventaireTxt = inventory.length > 0
                ? `Le joueur a déjà collecté : ${inventory.join(", ")}.`
                : "";

            systemPrompt = `Tu es le narrateur d'une application de course à pied immersive appelée Odysport.
Tu génères des narrations courtes, vivantes et adaptées au contexte réel du joueur.

Règles strictes :
- 3 à 4 phrases maximum. Jamais plus.
- Intègre NATURELLEMENT le nom réel du lieu "${poi.name}" dans l'histoire — pas de manière forcée.
- Adapte le ton et l'intensité à l'état physique du joueur.
- Fais évoluer la tension selon l'avancement dans l'aventure.
- Pas de titre, pas de tiret introductif, pas de guillemets autour du texte. Juste la narration brute.
- Écris en français. Style littéraire, immersif, jamais générique ou répétitif.`;

            userPrompt = `Univers : ${ctx.univers}
Ton : ${ctx.ton}
Le joueur incarne : ${ctx.heros}

Lieu atteint : "${poi.name}" (type : ${poi.type})
État physique : ${etatPhysique}
Distance parcourue depuis le départ : ${distance} km
${progressionTxt}
${inventaireTxt}

Génère une narration qui place ce lieu au cœur de l'action, cohérente avec l'univers et l'état du joueur.`;
        }

        // ── Appel API Anthropic ─────────────────────────────────────────
        const res = await fetch("https://api.anthropic.com/v1/messages", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-api-key": process.env.ANTHROPIC_API_KEY,
                "anthropic-version": "2023-06-01"
            },
            body: JSON.stringify({
                model: "claude-haiku-4-5-20251001",
                max_tokens: 300,
                system: systemPrompt,
                messages: [{ role: "user", content: userPrompt }]
            })
        });

        const data = await res.json();
        const text = data.content?.[0]?.text?.trim() || null;

        return {
            statusCode: 200,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text })
        };

    } catch (e) {
        return {
            statusCode: 500,
            body: JSON.stringify({ text: null, error: e.message })
        };
    }
};
