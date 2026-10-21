# 2pm-web

2pm web app (waku + bun).

CI: Gitea Actions on a self-hosted host-mode runner builds + pushes the
image to the gitea OCI registry and bumps the chart tag. CD: Argo CD (k3s,
ovh-sg-1) syncs the chart from this repo - pull model, CI never touches
the cluster (the release push fires a gitea webhook; argo refreshes +
auto-syncs).
