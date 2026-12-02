package com.converter.docxjats.dto;

public class RegisterRequest {
    private String username;
    private String password;
    private String nombreCompleto;
    private String email;
    private String doi;
    private boolean otraRevista;
    private String orcid;

    public RegisterRequest() {}

    public RegisterRequest(String username, String password, String nombreCompleto, String email) {
        this.username = username;
        this.password = password;
        this.nombreCompleto = nombreCompleto;
        this.email = email;
    }

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

    public String getPassword() {
        return password;
    }

    public void setPassword(String password) {
        this.password = password;
    }

    public String getNombreCompleto() {
        return nombreCompleto;
    }

    public void setNombreCompleto(String nombreCompleto) {
        this.nombreCompleto = nombreCompleto;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getDoi() {
        return doi;
    }

    public void setDoi(String doi) {
        this.doi = doi;
    }

    public boolean isOtraRevista() {
        return otraRevista;
    }

    public void setOtraRevista(boolean otraRevista) {
        this.otraRevista = otraRevista;
    }

    public String getOrcid() {
        return orcid;
    }

    public void setOrcid(String orcid) {
        this.orcid = orcid;
    }
}

