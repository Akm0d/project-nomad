# ARM64 release operations

The [workflow](../.github/workflows/nomad-arm64.yml) checks the latest non-prerelease at 12:17 UTC daily and on relevant main changes. PRs build and test without publishing. Manual runs can publish from main. The repository token requires packages and contents write access in the publisher only.

- Numeric tags are plain upstream releases. The upstream tag tracks a tested build of the current release. When upgrading this pipeline within one release the existing numeric tag stays intact.
- The enhanced image is tagged latest and VERSION-akmod.RUN.ATTEMPT. Pin a digest for rollback. The displayed version remains the upstream version. Check the OCI revision for the fork commit and io.nomad.upstream for the release commit.
- The build applies the cumulative application diff since 59a4f1b (the fork before its first application patch) to a clean release tree. Only admin, Dockerfile, install and integrations are included. Never change the baseline without reviewing that diff. A conflict, moved release, downgrade or failed check blocks publishing. Review application changes before merging.
- Both images must pass architecture, version and startup checks with fresh MySQL and Redis. These fixtures do not test upgrades, model quality or real host mounts. On success the upstream-stable mirror records the plain release tree without workflows and a Fork trailer for deduplication.
- Tag updates and Git pushes are separate operations. Check the summary, digests and mirror after partial failure. A retry can publish another versioned tag. Hosts require a separate deployment. Back up the database and retain the previous digest before any upgrade. Restoring an older schema may require the backup.

## Optional independent schedule monitor

GitHub can disable scheduled workflows after 60 days of public repository inactivity. A job cannot report its own absence. This optional Home Assistant package uses the public GitHub API once per hour. It reports a problem if no successful daily run occurred in 48 hours. Treat an unavailable sensor as a monitoring failure. This file does not change any running Home Assistant instance.

```yaml
binary_sensor:
  - platform: rest
    name: NOMAD ARM64 schedule stale
    unique_id: nomad_arm64_schedule_stale
    device_class: problem
    resource: "https://api.github.com/repos/Akm0d/project-nomad/actions/workflows/nomad-arm64.yml/runs?branch=main&event=schedule&status=success&per_page=1"
    scan_interval: 3600
    value_template: >-
      {% set runs = value_json.workflow_runs | default([]) %}
      {{ 'ON' if not runs or as_timestamp(now()) - as_timestamp(runs[0].updated_at, 0) > 172800 else 'OFF' }}
```

The sensor initially shows a problem until the first scheduled success. A manual run cannot mask a disabled schedule. Review [Actions](https://github.com/Akm0d/project-nomad/actions/workflows/nomad-arm64.yml) if the sensor stays on.
