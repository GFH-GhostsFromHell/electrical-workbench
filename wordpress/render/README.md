# Render WordPress staging

The Blueprint targets the editorial branch and provisions two separate Ohio services. WordPress has 5 GB of persistent disk space. MariaDB has 2 GB and accepts connections over Render's private network. The services use the 512 MB compute tier. Keep Blueprint auto-sync and Git auto-deploy disabled during initial setup.

On the WordPress service, Render generates the maintenance password for the user `blog-maintainer`. Retrieve it privately from the service's Environment panel. You can replace it there with your own: 16 to 72 characters, using only letters, numbers and `+ / = _ -`. The blog does not start with anything else. All WordPress routes, including the initial installer, require this sign-in, on a page at `/ewb-gate/`. The health endpoint reports database readiness. Complete the WordPress installer with a separate owner admin account, then follow the private package setup in [the editorial README](../README.md). Recheck TLS, anonymous route protection, signed-in previews, the library and document permissions using synthetic material.

Keep the purchased Savoy and Embed Any Document Plus archives outside Git and CI. The Docker image includes the original child theme and companion plugin for fresh disks. Update them via original-only ZIPs on an installed site. Set up database-native exports, a WordPress-file backup and a restore test before opening the site.

The future production route is a narrow redirect from the Workbench app's `/blog` to a dedicated blog origin. This isolates WordPress scripts from application sessions. Verify the blog hostname, certificate, canonical URLs and app sign-in before connecting that route. The Blueprint lists the blog address and keeps the staging gate active.

## Open the blog

`EWB_BLOG_PUBLIC` is `yes`: readers need no password. `EWB_PUBLIC_ORIGIN` only sets the address. Follow the steps in [BLOG_OPERATIONS.md](../../docs/BLOG_OPERATIONS.md). The image also contains `ewb-backup` and `ewb-restore`, described there.
