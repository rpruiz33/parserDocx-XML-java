package com.converter.docxjats.controller;

import com.converter.docxjats.security.AuthTokenManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
public class AdminControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AuthTokenManager authTokenManager;

    @Test
    public void testAdminEndpointsRequireAdminRole() throws Exception {
        String editorToken = authTokenManager.createSessionToken(1L, "editor", "Editor Test", "ROLE_EDITOR");
        String adminToken = authTokenManager.createSessionToken(2L, "admin", "Admin Test", "ROLE_ADMIN");

        // Sin sesión -> 401
        mockMvc.perform(get("/api/admin/usuarios"))
                .andExpect(status().isUnauthorized());

        // Con rol EDITOR -> 403
        mockMvc.perform(get("/api/admin/usuarios")
                        .header("Authorization", "Bearer " + editorToken))
                .andExpect(status().isForbidden());

        // Con rol ADMIN -> 200 OK
        mockMvc.perform(get("/api/admin/usuarios")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray());

        mockMvc.perform(get("/api/admin/resumen")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalUsuarios").exists())
                .andExpect(jsonPath("$.totalDocumentos").exists());

        // Admin no puede desactivarse a sí mismo -> 400
        mockMvc.perform(patch("/api/admin/usuarios/2/activo")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"activo\": false}"))
                .andExpect(status().isBadRequest());

        // Regla de administrador único: no se puede promover a otro usuario a ROLE_ADMIN -> 400
        mockMvc.perform(patch("/api/admin/usuarios/1/rol")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rol\": \"ROLE_ADMIN\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    public void testDeactivatingUserInvalidatesActiveSessions() {
        String token = authTokenManager.createSessionToken(99L, "editor_temp", "Temp", "ROLE_EDITOR");
        org.assertj.core.api.Assertions.assertThat(authTokenManager.getSession(token)).isNotNull();

        authTokenManager.invalidateAllUserSessions(99L);
        org.assertj.core.api.Assertions.assertThat(authTokenManager.getSession(token)).isNull();
    }
}

