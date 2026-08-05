# 12 - Plan de rollback

1. Mantener tag/commit desplegado anterior.
2. Tomar backup antes de migrar.
3. Si falla app sin migracion destructiva: redeploy de imagen/version anterior.
4. Si falla migracion: detener API, restaurar backup en entorno controlado, validar conteos e integridad, apuntar stack a DB restaurada.
5. Validar health, login y flujos criticos.
6. Documentar incidente, causa y datos impactados.

Brecha: no se encontro prueba de restauracion ejecutada; rollback con DB no esta comprobado.

