# ARM64 release operations

The [workflow](../.github/workflows/nomad-arm64.yml) tracks stable releases from Crosstalk-Solutions/project-nomad. Enable Actions on the fork and check the first run after merge. The schedule is 12:17 UTC daily. A manual run on main uses the same checks. Pull requests can test the build without publishing.

- The build uses the upstream release tag directly. A clean MySQL and Redis fixture tests startup and /api/health, including a second check after ten seconds. The fixture does not exercise a database upgrade, host Docker integration or optional applications.
- The publisher loads the tested artifact on a separate runner. It pushes the numeric tag and latest to ghcr.io/akm0d/project-nomad before recording the release on upstream-stable. This snapshot branch preserves the release tree except for .github/workflows. Its commit subject records the original SHA. Keep local edits off that branch. The workflow never force-pushes or merges application code into main.
- The repository token needs packages:write and contents:write in the publish job. The first package usually starts private. Keep it private and authenticate the host with read:packages, or explicitly choose public visibility for anonymous pulls. No credentials belong in Compose or this repository.
- Only the image is published. Hosts do not update until an operator changes or redeploys the Compose service. Keep the prior digest and a restorable database backup before an upgrade. A downgrade after migrations may require restoring that backup.
- A registry push and a Git push cannot be atomic. On a partial failure check the version and latest tags, image revision label, and snapshot branch before retrying. A retry can rebuild an unpublished snapshot version. A completed snapshot skips rebuilding that version. A moved tag, downgrade, or unrecognized snapshot commit stops the workflow.
- The run summary checks whether upstream publishes ARM64 application and updater images. Review native support before switching. No automatic provider change occurs.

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
