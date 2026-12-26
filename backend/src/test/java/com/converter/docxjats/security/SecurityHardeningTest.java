package com.converter.docxjats.security;

import com.converter.docxjats.dto.ComplianceReportDto;
import com.converter.docxjats.service.impl.ComplianceValidationServiceImpl;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.MatcherAssert.assertThat;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
public class SecurityHardeningTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ComplianceValidationServiceImpl complianceService;

    @Test
    public void testOwaspSecurityHeadersArePresent() throws Exception {
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().string("Referrer-Policy", "strict-origin-when-cross-origin"))
                .andExpect(header().exists("Content-Security-Policy"))
                .andExpect(header().exists("Cache-Control"));
    }

    @Test
    public void testXxeExternalEntityIsBlocked() {
        String xxePayload = """
            <?xml version="1.0" encoding="utf-8"?>
            <!DOCTYPE article [
              <!ENTITY xxe SYSTEM "file:///etc/passwd">
            ]>
            <article article-type="research-article" dtd-version="1.1" xml:lang="es">
              <front><article-meta><title-group><article-title>&xxe;</article-title></title-group></article-meta></front>
              <body><p>&xxe;</p></body>
              <back></back>
            </article>
            """;

        ComplianceReportDto report = complianceService.auditCompliance(xxePayload);
        assertThat(report.pmcApto(), is(false));
    }

    @Test
    public void testHoneypotPathsReturn404() throws Exception {
        mockMvc.perform(get("/.env"))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/wp-admin"))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/internal/secret-key"))
                .andExpect(status().isNotFound());
    }
}

