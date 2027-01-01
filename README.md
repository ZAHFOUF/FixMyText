# TextResolver

Application Windows x64 de correction, reformulation et traduction. Electron lance Codex CLI en arrière-plan. Le texte est saisi manuellement et le résultat se copie à la demande.

## Utiliser l’application

1. Lancez `out/TextResolver Setup 1.0.0.exe` et suivez l’assistant NSIS. Ce build local est non signé. Pour essayer l’application sans installation, conservez tout le dossier `out/win-unpacked` et ouvrez `TextResolver.exe`.
2. Installez séparément [Codex CLI](https://developers.openai.com/codex/cli/) si nécessaire. Avec Node.js et npm, utilisez `npm install -g @openai/codex`. Vérifiez `codex --version` dans un nouveau terminal.
3. Lancez TextResolver. Cliquez sur **Se connecter** et terminez le flux officiel dans le navigateur. Vous pouvez aussi lancer `codex login` dans un terminal et vérifier `codex login status`. Les identifiants restent gérés par Codex.
4. Si nécessaire, ouvrez **Configuration**, indiquez le chemin complet de l’exécutable de confiance, testez la connexion puis enregistrez. `where.exe codex` permet de retrouver les installations. Si le PATH a changé, redémarrez l’application.
5. Dans **Text Resolver**, choisissez une action, saisissez votre texte puis cliquez sur **Exécuter**. **Annuler** interrompt le processus et ses descendants. **Copier** place la réponse dans le presse-papiers Windows.

Le CLI s’exécute localement et peut transmettre le contenu au service IA configuré. Un accès réseau et un compte disposant des droits nécessaires peuvent être requis. Les diagnostics peuvent contenir votre texte. Relisez-les avant tout partage.

## Configuration

- Le champ vide recherche `codex.exe`, puis `codex.cmd`, dans le PATH. Pour un wrapper npm, TextResolver exécute directement Node.js avec le script voisin `node_modules/@openai/codex/bin/codex.js`. Les autres wrappers ne sont pas interprétés.
- **Tester la connexion** vérifie la version et l’état d’authentification sans envoyer de prompt. Le premier traitement teste l’accès effectif au modèle. Laissez le modèle vide pour employer celui de Codex ou saisissez son identifiant.
- Le délai est de 120 secondes par défaut, réglable de 1 à 3 600 secondes. Si des serveurs MCP ralentissent le démarrage, augmentez le délai ou essayez `--ignore-user-config` sur un CLI récent. Ce dernier argument conserve l’authentification mais ignore les réglages utilisateur de Codex, notamment le modèle configuré.
- Saisissez un argument par ligne, sans guillemets. Le MVP accepte `--strict-config`, `--ignore-user-config`, `--json`, `--color=never` ou `--color=auto`. La liste limite les conflits avec les options contrôlées par l’application. N’y inscrivez aucun secret.
- Ajoutez une action avec **+**, modifiez son nom et son prompt en gardant `{{text}}`, choisissez l’action par défaut, puis cliquez sur **Enregistrer**. La corbeille supprime l’action sélectionnée. Conservez au moins une action.
- Les paramètres sont enregistrés dans `%APPDATA%\TextResolver\settings.json`. **Restaurer les valeurs par défaut** remplace les personnalisations après confirmation. L’application ne conserve aucun historique de texte.

## Développer et générer l’installateur

Sous Windows x64, avec Node.js 24 LTS ou 26 et npm, depuis la racine du dépôt dans PowerShell, exécutez les commandes suivantes. Le premier build nécessite Internet pour télécharger Electron et les outils NSIS.

```powershell
npm.cmd ci
npm.cmd test
npm.cmd start
```

Le script de lancement efface `ELECTRON_RUN_AS_NODE` dans son propre terminal Windows pour garantir l’ouverture de la fenêtre Electron. Pour un lancement direct du binaire depuis une console qui définit cette variable, utilisez d’abord `Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue`. Fermez l’application avant de produire le paquet.

```powershell
npm.cmd run dist
```

L’installateur se trouve dans `out\TextResolver Setup 1.0.0.exe`. `npm.cmd run build` effectue le contrôle TypeScript et compile les bundles locaux dans `dist`. Les tests utilisent des sous-processus de simulation et des dossiers temporaires, sans compte ni consommation de crédits.

Pour une vérification réelle, essayez « Les enfant joue. » avec **Corriger la grammaire**. Vérifiez le résultat, la copie et les diagnostics, puis modifiez l’action par défaut et relancez l’application pour vérifier sa persistance.

## Organisation

- `src/ui.tsx` et `src/ui.css` contiennent l’interface React. Le renderer est isolé et sans accès à Node.js.
- `src/shared.ts`, `src/preload.ts` et `src/main.ts` définissent la passerelle typée et ses opérations.
- `src/config.ts` valide les paramètres et les écrit par remplacement atomique. `src/prompt.ts` remplace littéralement les occurrences de `{{text}}`.
- `src/codex.ts` implémente le contrat de provider. D’après le [mode non interactif](https://developers.openai.com/codex/noninteractive/) et la [référence CLI](https://developers.openai.com/codex/cli/reference/), l’application utilise `codex exec --ephemeral --skip-git-repo-check --sandbox read-only -o <fichier> [options] -`. Le prompt arrive sur stdin. Seul le fichier de réponse finale est lu, dans un répertoire temporaire supprimé après traitement.
- `src/process.ts` lance les processus sans shell ni console supplémentaire, limite les diagnostics, interdit les opérations concurrentes et pilote l’annulation par `taskkill /T /F` sous Windows.
