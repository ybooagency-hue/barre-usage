# barre-usage

Mod Claude Code : une barre au-dessus de la zone de message avec le contexte de la session, son coût estimé, la limite des 5 h et celle de la semaine.

Le coût affiché est une estimation, pas une facture.

## Installation

Dépôt privé : l'ordinateur doit être connecté à un compte GitHub qui a accès au dépôt (`gh auth login`, puis `gh auth setup-git`).

Dans un terminal, à l'invite de Claude Code :

```
/plugin install barre-usage --marketplace ybooagency-hue/barre-usage
```

Réponds `y` pour ajouter la marketplace, puis choisis la portée utilisateur.

Depuis un shell :

```
claude plugin install barre-usage --marketplace ybooagency-hue/barre-usage
```

Dans l'app Claude (onglet Code) : clique sur + à côté de la zone de message, puis Plugins, Add marketplace avec `ybooagency-hue/barre-usage`, puis Add plugin.
